import { JOURNEY_CITIES, getJourneyCity } from "../core/journeyCities.js";
import { SkySync } from "../core/skySync.js";
import { FRACTURE, GAME } from "../core/constants.js";
import { AudioBank } from "../core/audio.js";
import { MusicLoop } from "../core/music.js";
import { RNG } from "../core/rng.js";
import { loadSettings, saveSettings } from "../core/storage.js";
import {
  ACHIEVEMENTS,
  applyProgressEvent,
  getAchievementProgress,
  getUnlockedThemes,
  loadProfile,
  saveProfile,
} from "../core/progress.js";
import { THEMES, getTheme } from "../core/themes.js";
import { circleAabbIntersect } from "../engine/collision.js";
import { Input } from "../engine/input.js";
import { roundImpactAt, ROUND_REVEAL_SECONDS } from "../engine/countdown.js";
import { GameLoop } from "../engine/gameLoop.js";
import { Difficulty } from "../engine/difficulty.js";
import { Owl } from "../engine/entities/owl.js";
import { getJourneyStages, getJourneyCityRecords, loadJourneyProgress, recordJourneyCompletion } from "../core/journeyProgress.js";
import { JourneyDirector } from "../systems/journey.js";
import { JourneyUI } from "../ui/journey.js";
import { Spawner } from "../systems/spawner.js";
import { Scoring } from "../systems/scoring.js";
import { Renderer } from "../render/renderer.js";
import { MenuUI } from "../ui/menu.js";
import { HudUI } from "../ui/hud.js";
import { GameOverUI } from "../ui/gameOver.js";

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

function unique(values) {
  return [...new Set((values || []).filter(Boolean))];
}

function isLocalDev() {
  return (
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.protocol === "file:"
  );
}

function assetCandidates(path) {
  const withoutSlash = String(path).replace(/^\/+/, "");
  const candidates = isLocalDev()
    ? [`./${withoutSlash}`]
    : [`/${withoutSlash}`, `./${withoutSlash}`];
  return Array.from(new Set(candidates));
}

function buildingFrameCandidates(index) {
  const padded = String(index).padStart(2, "0");
  return unique([
    ...assetCandidates(`assets/obstacles/buildings/building_${padded}.png`),
    ...assetCandidates(`assets/obstacles/buildings/building_${index}.png`),
    ...assetCandidates(`assets/obstacles/building_${padded}.png`),
    ...assetCandidates(`assets/obstacles/building_${index}.png`),
  ]);
}

function audioCandidates(wavName, mp3Name) {
  return unique([
    ...assetCandidates(`assets/audio/${wavName}`),
    ...(mp3Name ? assetCandidates(`assets/audio/${mp3Name}`) : []),
  ]);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadFirstImage(candidates) {
  let lastError = null;

  for (const src of unique(candidates)) {
    try {
      return await loadImage(src);
    } catch (error) {
      lastError = error;
    }
  }

  throw (
    lastError ||
    new Error(`Failed to load image from candidates: ${unique(candidates).join(", ")}`)
  );
}

async function loadOptionalImage(candidates) {
  try {
    return await loadFirstImage(candidates);
  } catch {
    return null;
  }
}

async function configureServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  // Capacitor uses bundled assets, not the public website's worker.
  if (window.Capacitor?.isNativePlatform?.() || location.protocol === "capacitor:") return;

  if (isLocalDev() && !document.querySelector('meta[name="owlfly-release"]')) {
    // Only remove OwlFly's own development worker, not all origin data.
    const own = new URL("./sw.js", location.href).href;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.filter(reg => [reg.active, reg.waiting, reg.installing]
      .some(worker => worker?.scriptURL === own)).map(reg => reg.unregister()));
    return;
  }

  // The prepared Pages worker is network-first and only falls back to a
  // complete, hash-verified release. Never force a mid-run reload.
  const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
  await registration.update();
}

function getDefaultProfile() {
  return {
    selectedTheme: "night",
    achievements: {},
    stats: {
      runs: 0,
      totalScore: 0,
      bestScore: 0,
      totalFlaps: 0,
    },
    unlocks: {
      themes: ["night"],
    },
  };
}

function getSafeProfile() {
  try {
    if (typeof loadProfile === "function") {
      const loaded = loadProfile();
      if (loaded && typeof loaded === "object") {
        const base = getDefaultProfile();
        return {
          ...base,
          ...loaded,
          stats: {
            ...base.stats,
            ...(loaded.stats || {}),
          },
          unlocks: {
            ...base.unlocks,
            ...(loaded.unlocks || {}),
          },
          achievements: {
            ...base.achievements,
            ...(loaded.achievements || {}),
          },
        };
      }
    }
  } catch (error) {
    console.warn("loadProfile() failed. Falling back to default profile.", error);
  }

  return getDefaultProfile();
}

function applyThemeToDOM(theme) {
  const th = theme || getTheme("night");
  const accent = th?.ui?.accent || "#7ef3d2";
  document.documentElement.style.setProperty("--accent", accent);

  const bodyBg = th?.sky?.bg || null;
  if (bodyBg) {
    document.body.style.background = bodyBg;
  }
}

function cloudFrameCandidates(index) {
  return unique([
    ...assetCandidates(`assets/obstacles/clouds/cloud_${index}.png`),
    ...assetCandidates(`assets/obstacles/cloud_${index}.png`),
  ]);
}

function glideOwlFrameCandidates(index) {
  return unique([
    ...assetCandidates(`assets/sprites/owl_frame_${index}.png`),
  ]);
}

function rewardSpriteCandidates() {
  return unique([
    ...assetCandidates("assets/rings/ring_1.png"),
    ...assetCandidates("assets/rings/ring_2.png"),
    ...assetCandidates("assets/rings/ring_3.png"),
  ]);
}

async function loadFrameSet(count, candidateFactory, label, onFrame) {
  const frames = await Promise.all(
    Array.from({ length: count }, async (_, offset) => {
      const index = offset + 1;
      const candidates = candidateFactory(index);
      const frame = await loadOptionalImage(candidates);

      if (!frame) {
        console.warn(`${label} sprite ${index} missing. Checked:`, candidates);
      }

      onFrame?.(offset, frame);
      return frame;
    })
  );

  return frames;
}

async function preloadSprites(renderer) {
  // Keep original sprite indices even when a request stalls or fails.
  // Fill ready artwork independently; the renderer uses collision-matched
  // silhouettes for individual missing obstacles.
  const clouds = Array(6).fill(null);
  const buildings = Array(13).fill(null);
  const refresh = () => renderer.setObstacleSprites({ clouds, buildings });
  const hazards = Promise.all([
    loadFrameSet(6, cloudFrameCandidates, "Cloud", (i, frame) => { clouds[i] = frame; refresh(); }),
    loadFrameSet(13, buildingFrameCandidates, "Building", (i, frame) => { buildings[i] = frame; refresh(); }),
  ]);
  const owl = [null, null, null];
  const flight = Promise.all(owl.map(async (_, i) => {
    owl[i] = await loadOptionalImage(glideOwlFrameCandidates(i));
    renderer.setOwlFrames(...owl);
    renderer.setGlideOwlFrames(...owl);
  }));
  const reward = loadOptionalImage(rewardSpriteCandidates()).then(sprite => renderer.setRewardSprite(sprite));
  await Promise.all([hazards, flight, reward]);
}

export function boot() {
  if (window.__owlfly_booted) return;
  window.__owlfly_booted = true;

  configureServiceWorker().catch((error) => {
    console.warn("Service worker setup failed:", error);
  });

  const canvas = document.getElementById("game");
  if (!canvas) {
    throw new Error("Missing canvas#game");
  }

  let uiRoot = document.getElementById("ui");
  if (!uiRoot) {
    uiRoot = document.createElement("div");
    uiRoot.id = "ui";
    document.body.appendChild(uiRoot);
  }

  const ensureUi = (id) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      uiRoot.appendChild(el);
    }
    return el;
  };

  const menuEl = ensureUi("menu");
  const hudEl = ensureUi("hud");
  const gameOverEl = ensureUi("gameover");

  const renderer = new Renderer(canvas);

  function syncCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);

    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  syncCanvasSize();
  window.addEventListener("resize", syncCanvasSize);
  window.addEventListener("orientationchange", syncCanvasSize);

  void preloadSprites(renderer).catch((error) => {
    console.warn("Sprite preload failed:", error);
  });

  const input = new Input(canvas);
  const rng = new RNG();
  const difficulty = new Difficulty();
  const owl = new Owl();
  const scoring = new Scoring();
  const spawner = new Spawner(rng, difficulty);

  let settings = loadSettings();
  // Device preference supersedes the legacy player-facing motion toggle.
  const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  settings.reducedMotion = !!motionPreference?.matches;
  motionPreference?.addEventListener?.("change", (event) => { settings.reducedMotion = event.matches; });
  let profile = getSafeProfile();

  const audio = new AudioBank(
    {
jump: audioCandidates("flap.wav"),
score: audioCandidates("score.wav"),
hit: audioCandidates("hit.wav"),
    },
    settings.audio
  );
  audio.setMuted(settings.muted);

  const music = new MusicLoop({
    enabled: settings.musicEnabled !== false,
    volume: settings?.audio?.music ?? 0.25,
  });

  const uiMenu = new MenuUI(menuEl);
  const uiHud = new HudUI(hudEl);
  const uiOver = new GameOverUI(gameOverEl);
  const uiJourney = new JourneyUI(ensureUi("journeyPanel"));
  let journeyProgress = loadJourneyProgress();
  const skySync = new SkySync();
  let selectedJourneyCity = null;

  const state = {
    mode: "intro",
    goTimer: 0,
    roundFade: 0,
    impactElapsed: 0,
    revealRemaining: 0,
    paused: false,
    playPhase: "normal",
    fractureTimer: 0,
    fractureProgress: 0,
    glideTimer: 0,
    reentryTimer: 0,
    invulnTimer: 0,
    passesSinceFracture: 0,
    rewardSpawnTimer: 0,
    rewards: [],
    owl,
    spawner,
    journey: null,
    scoring,
    difficulty,
    settings,
    theme: getTheme(profile.selectedTheme),
    profile,
  };

  applyThemeToDOM(state.theme);
  music.setTheme(state.theme?.id);

  let runEarned = [];
  let runUnlockedThemes = [];
  let profileDirty = false;
  let foreground = true;
  let nativeActive = window.__owlflyNativeActive !== false;
  let pageActive = true;
  let needsResume = false;
  let activityEpoch = 0;
  let introTimer = 0;
 
  const intro = ensureUi("brandIntro");
  intro.className = "brandIntro hidden";
  intro.innerHTML = `
    <div class="brandIntroContent">
      <svg class="brandEmblem" viewBox="0 0 120 112" aria-hidden="true" focusable="false">
        <path class="brandFacet brandFacet1" d="M60 5 L60 72 L6 103 Z"/>
        <path class="brandFacet brandFacet2" d="M60 5 L114 103 L60 72 Z"/>
        <path class="brandFacet brandFacet3" d="M6 103 L60 72 L114 103 Z"/>
        <path class="brandOutline" d="M60 5 L114 103 L6 103 Z M60 5 V72 L6 103 M60 72 L114 103"/>
      </svg>
      <div class="brandWords" aria-hidden="true">
        <span style="--word-index:0">From</span>
        <span style="--word-index:1">A</span>
        <span style="--word-index:2">Birds</span>
        <span style="--word-index:3">Eye</span>
        <span style="--word-index:4">View</span>
      </div>
     </div>`;
  const resumePanel = ensureUi("resumeFlight");
  resumePanel.className = "resumeFlight hidden";
  resumePanel.innerHTML = '<button type="button" class="primary">Resume flight</button>';

  function finishIntro() {
    if (state.mode !== "intro" || !foreground) return;
    clearTimeout(introTimer);
    intro.classList.add("hidden");
    input.requireFreshPress();
    toMenu();
  }

  function scheduleIntro() {
    clearTimeout(introTimer);
    if (state.mode !== "intro" || !foreground) return;
    const reduced = settings.reducedMotion || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    intro.classList.toggle("brandReduced", !!reduced);
    // Replay the sequence from the first word if the app resumes mid-splash.
    intro.classList.remove("brandSequence");
    void intro.offsetWidth;
    intro.classList.add("brandSequence");
    introTimer = setTimeout(finishIntro, reduced ? 1200 : 4400);
  }

  function resumeFlight() {
    if (!foreground || !needsResume) return;
    needsResume = false;
    resumePanel.classList.add("hidden");
    input.requireFreshPress();
    state.paused = false;
    loop.setPaused(false);
    audio.setActive(true);
    void prime();
  }

  function bindOverlayButton(button, action) {
    button.addEventListener("click", action);
    button.addEventListener("keydown", (event) => {
      if (event.code !== "Enter" && event.code !== "Space") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) action();
    });
  }

  bindOverlayButton(resumePanel.querySelector("button"), resumeFlight);

  function syncActivity() {
    const active = nativeActive && pageActive && !document.hidden;
    if (active === foreground) return;
    foreground = active;
    activityEpoch++;
    input.clearHeld();
    uiMenu.setFlightActive(active);
    if (!active) {
      clearTimeout(introTimer);
       music.stop();
      audio.setActive(false);
      if (state.mode === "playing" || state.mode === "ready" || state.mode === "crash") {
        needsResume = true;
        state.paused = true;
      }
      loop.stop();
      return;
    }
    loop.start();
    loop.setPaused(state.paused);
    if (needsResume && (state.mode === "playing" || state.mode === "ready" || state.mode === "crash")) {
      resumePanel.classList.remove("hidden");
    } else {
      needsResume = false;
      audio.setActive(true);
      if (state.mode === "intro") scheduleIntro();
      else if (audio.getContext()) void prime();
    }
  }

  function applyMusicState() {
    const enabled =
      foreground && !needsResume && !state.paused &&
      (state.mode === "menu" || state.mode === "playing") &&
      !settings.muted &&
      settings.musicEnabled !== false &&
      (settings?.audio?.music ?? 0) > 0;

    music.setEnabled(enabled);
    if (!enabled) return;

    music.setArrangement(state.mode === "playing" ? "flight" : "menu");
    music.setFlightInterval(difficulty.spawnInterval);
    const modeMult = state.mode === "playing" ? 1.0 : 0.85;
    music.setVolume(clamp01((settings?.audio?.music ?? 0.25) * modeMult));
    music.start({ themeId: state.theme?.id });
  }

  async function prime() {
    if (!foreground || needsResume) return;
    audio.setMix(settings.audio);
    await audio.prime();
    if (!foreground || needsResume) return;

    const ctx = audio.getContext();
    const dest = audio.getMasterGain() || ctx?.destination;
    if (ctx && dest) {
      music.attach({ ctx, destination: dest });
    }

    applyMusicState();
  }

  function primeOnGesture(event) {
    // Let the native Fly click own its gesture. Touch pointerup also works on
    // browsers that do not grant media activation on touch pointerdown.
    if (event.target?.closest?.("#startBtn") || audio.getContext()?.state === "running") return;
    void prime().catch(error => console.warn("Audio activation deferred:", error));
  }

  window.addEventListener("pointerup", primeOnGesture, { passive: true });
  window.addEventListener("keydown", primeOnGesture);

  function handleProgress(evt) {
    const res = applyProgressEvent(profile, evt);
    profile = res.profile;
    state.profile = profile;
    profileDirty = true;

    if (res.earned.length || res.unlockedThemes.length) {
      for (const a of res.earned) {
        if (!runEarned.find((x) => x.id === a.id)) {
          runEarned.push(a);
        }
      }

      for (const id of res.unlockedThemes) {
        if (!runUnlockedThemes.includes(id)) {
          runUnlockedThemes.push(id);
        }
      }

      saveProfile(profile);
      profileDirty = false;

      if (state.mode === "playing") {
        for (const id of res.unlockedThemes) {
          uiHud.toast?.(`✨ Theme unlocked: ${getTheme(id).name}`);
        }
        for (const a of res.earned) {
          uiHud.toast?.(`🏆 ${a.title}`);
          break;
        }
      }
    }
  }

  function setTheme(themeId) {
    const th = getTheme(themeId);
    const unlocked = getUnlockedThemes(profile);

    if (!unlocked.includes(th.id)) {
      uiHud.toast?.(`🔒 ${th.name} locked — ${th.unlock?.text || "keep playing"}`);
      return;
    }

    profile.selectedTheme = th.id;
    state.theme = th;
    applyThemeToDOM(th);
    saveProfile(profile);

    music.setTheme(th.id);
    applyMusicState();

    if (state.mode === "menu") {
      toMenu(menuOptions);
    }
  }

  function resetPhaseState() {
    state.playPhase = "normal";
    state.fractureTimer = 0;
    state.fractureProgress = 0;
    state.glideTimer = 0;
    state.reentryTimer = 0;
    state.invulnTimer = 0;
    state.passesSinceFracture = 0;
    state.rewardSpawnTimer = 0;
    state.rewards.length = 0;
    owl.clearFlightProfile();
  }

  function hardResetRun() {
    difficulty.reset();
    owl.reset();
    spawner.reset();
    state.paused = false;
    resetPhaseState();
  }

  let startingGame = false;

  async function startGame() {
    if (!foreground || needsResume || startingGame || state.mode !== "menu") return;
    const startEpoch = activityEpoch;

    // Claim the tap synchronously, with visible feedback. Asset decoding and
    // WebAudio activation may be slow or never settle; neither gates the run.
    startingGame = true;
    const departure = state.mode === "menu" ? uiMenu.beginDeparture() : Promise.resolve();
    try {
      void prime().catch(error => console.warn("Audio activation deferred:", error));
      await departure;
    } finally {
      startingGame = false;
    }

    if (!foreground || startEpoch !== activityEpoch) return;
    showFlightSelection();
  }

  function showFlightSelection(cityId) {
    state.journey = null;
    state.spawner = spawner;
    spawner.reset();
    state.mode = "selection";
    input.requireFreshPress();
    uiMenu.hide();
    uiHud.hide();
    uiOver.hide();
    const stages=getJourneyStages(journeyProgress);
    const cities=getJourneyCityRecords(journeyProgress);
    if(cityId&&cities.some(r=>r.city.id===cityId&&r.unlocked))selectedJourneyCity=cityId;
    const preferred=stages.find(s=>s.unlocked&&!s.completed)?.route;
    const city=JOURNEY_CITIES.find(c=>c.id===selectedJourneyCity)??getJourneyCity(preferred);
    uiJourney.showSelection(stages,city,chooseFlight);
    void skySync.refreshIfNeeded();
    applyMusicState();
  }

  function chooseFlight(id) {
    if (!foreground || needsResume || !["selection", "arrival"].includes(state.mode)) return;
    if (id === "home") return toMenu();
    if (id === "selection") return showFlightSelection();
    if (id === "atlas" || id==="sky" || id==="support" || id.startsWith("city:")) {
      state.mode="selection";
      state.journey=null;state.spawner=spawner;spawner.reset();
      input.requireFreshPress();
      if(id==="atlas")return uiJourney.showAtlas(getJourneyCityRecords(journeyProgress),chooseFlight);
      if(id==="support")return uiJourney.showSupport(chooseFlight);
      if(id.startsWith("city:"))return showFlightSelection(id.slice(5));
      return showSkySettings();
    }
    const stage = getJourneyStages(journeyProgress).find(item => item.route.id === id && item.unlocked);
    if (id !== "endless" && !stage) return;
    state.journey = stage ? new JourneyDirector(stage.route) : null;
    if(stage)selectedJourneyCity=getJourneyCity(stage.route).id;
    state.spawner = state.journey ?? spawner;
    beginReady(false);
    void prime().catch(error => console.warn("Audio activation deferred:", error));
  }

  function showSkySettings() {
    uiJourney.showSky(skySync,(id,station,stale)=>{
      if(id!=="apply-sky")return chooseFlight(id);
      skySync.configure(station,stale);
      const refresh=skySync.refreshIfNeeded(true);
      showSkySettings();
      void refresh.then(()=>{if(state.mode==="selection"&&uiJourney.view==="sky")showSkySettings();});
    });
  }

  function beginReady(automatic) {
    input.requireFreshPress();
    hardResetRun();
    state.journey?.reset();
    state.skySnapshot=state.journey?skySync.snapshot():null;
    scoring.reset();
    state.goTimer = 0;
    state.mode = "ready";
    state.impactElapsed = 0;
    state.revealRemaining = automatic ? ROUND_REVEAL_SECONDS : 0;
    state.roundFade = automatic ? 1 : 0;

    runEarned = [];
    runUnlockedThemes = [];

    uiMenu.hide();
    uiOver.hide();
    uiJourney.hide();

    uiHud.show({
      muted: settings.muted,
      onToggleMute: () => toggleMute(),
      best: scoring.best,
      journey: state.journey?.route,
      pickupTotal:state.journey?.pickupTotal??0,
      skyLabel:state.skySnapshot ? state.skySnapshot.condition+" · "+state.skySnapshot.source : "",
      onMenu: () => toMenu(),
    });
    uiHud.setScore(0);
    if (!automatic) uiHud.toast?.("Tap to flap · Hold to climb", 2400);

    applyMusicState();
  }

  let menuOptions = false;
  function toMenu(optionsOnly = false) {
    menuOptions = optionsOnly;
    state.mode = "menu";
    state.journey = null;
    state.spawner = spawner;
    uiJourney.hide();
    needsResume = false;
    resumePanel.classList.add("hidden");
    loop.setPaused(false);
    state.goTimer = 0;
    state.roundFade = 0;
    state.impactElapsed = 0;
    state.revealRemaining = 0;
    state.paused = false;
    input.requireFreshPress();

    uiHud.hide();
    uiOver.hide();

    uiMenu.show({
      optionsOnly,
      onBack: () => toMenu(),
      muted: settings.muted,
      musicEnabled: settings.musicEnabled !== false,
      audio: settings.audio,
      themes: THEMES,
      selectedTheme: profile.selectedTheme,
      unlockedThemes: getUnlockedThemes(profile),
      achievements: ACHIEVEMENTS.map((a) => ({
        ...a,
        progress: getAchievementProgress(profile, a.id),
        earned: !!profile.achievements?.[a.id],
      })),
      stats: profile.stats,
      onStart: () => startGame(),
      onToggleMute: () => toggleMute(),
      onToggleMusic: () => toggleMusic(),
      onAudioChange: (partial) => updateAudio(partial),
      onResetAudio: () => resetAudio(),
      onSelectTheme: (id) => setTheme(id),
    });

    applyMusicState();
  }

  function toggleMute() {
    settings.muted = !settings.muted;
    audio.setMuted(settings.muted);
    saveSettings(settings);
    applyMusicState();

    if (state.mode === "menu") toMenu(menuOptions);
    uiHud.setMuted(settings.muted);
  }

  function toggleMusic() {
    settings.musicEnabled = settings.musicEnabled === false;
    saveSettings(settings);
    applyMusicState();

    if (state.mode === "menu") toMenu(menuOptions);
  }

  function updateAudio(partial) {
    settings.audio = { ...(settings.audio || {}), ...(partial || {}) };
    audio.setMix(settings.audio);
    music.setVolume(clamp01(settings.audio?.music ?? 0.25));
    saveSettings(settings);
    applyMusicState();
  }

  function resetAudio() {
    settings.audio = {
      master: 1.0,
      sfx: 0.9,
      music: 0.25,
      flap: 0.75,
      score: 0.35,
      hit: 0.95,
    };

    audio.setMix(settings.audio);
    music.setVolume(clamp01(settings.audio?.music ?? 0.25));
    saveSettings(settings);
    applyMusicState();

    if (state.mode === "menu") toMenu(menuOptions);
  }

  function playSfx(key, opts = {}) {
    if (settings.muted) return;

    audio.play(key, {
      gain: opts.gain ?? 1,
      jitterRate: !!opts.jitterRate,
    });
  }

  function beginFracture() {
    if (state.playPhase !== "normal") return;

    state.playPhase = "fracture";
    state.fractureTimer = FRACTURE.TRANSITION_DURATION;
    state.glideTimer = FRACTURE.GLIDE_DURATION;
    state.invulnTimer = FRACTURE.TRANSITION_DURATION;
    state.fractureProgress = 0;
    state.rewardSpawnTimer = 0;
    state.rewards.length = 0;
    state.passesSinceFracture = 0;
    uiHud.toast?.("⚡ Fracture opening", 1100);
  }

  function enterGlide() {
    state.playPhase = "glide";
    state.fractureProgress = 1;
    state.rewardSpawnTimer = 0;
    state.rewards.length = 0;
    state.invulnTimer = 0;
    spawner.reset();
    owl.setFlightProfile(
      {
        gravityScale: FRACTURE.GLIDE_GRAVITY_SCALE,
        jumpScale: FRACTURE.GLIDE_JUMP_SCALE,
        maxFallScale: FRACTURE.GLIDE_MAX_FALL_SCALE,
        rotDownScale: FRACTURE.GLIDE_ROT_DOWN_SCALE,
      },
      "glide"
    );
    uiHud.toast?.("✨ Glide mode — touch down to reenter", 1500);
  }

  function beginReentry() {
    if (state.playPhase !== "glide") return;

    state.playPhase = "reentry";
    state.reentryTimer = FRACTURE.REENTRY_DURATION;
    state.invulnTimer = FRACTURE.REENTRY_INVULN;
    state.rewards.length = 0;
    state.rewardSpawnTimer = 0;
    state.fractureProgress = 0.35;
    owl.clearFlightProfile();
    spawner.reset();
    uiHud.toast?.("🌀 Reentry", 900);
  }

  function finishReentry() {
    state.playPhase = "normal";
    state.reentryTimer = 0;
    state.fractureProgress = 0;
    state.rewards.length = 0;
    state.glideTimer = 0;
  }

  function spawnReward() {
    const yMid = GAME.BASE_HEIGHT * 0.5;
    const wave = Math.sin((state.glideTimer * 2.4) + state.rewards.length * 0.65) * 110;
    const y = clamp(
      yMid + wave,
      FRACTURE.REWARD_TRACK_TOP,
      FRACTURE.REWARD_TRACK_BOTTOM
    );

    state.rewards.push({
      x: GAME.BASE_WIDTH + 38,
      y,
      r: FRACTURE.REWARD_RADIUS,
      active: true,
    });
  }

  function updateRewards(dt, circle) {
    state.rewardSpawnTimer += dt;
    while (state.rewardSpawnTimer >= FRACTURE.REWARD_INTERVAL) {
      state.rewardSpawnTimer -= FRACTURE.REWARD_INTERVAL;
      spawnReward();
    }

    for (let i = state.rewards.length - 1; i >= 0; i--) {
      const reward = state.rewards[i];
      reward.x -= FRACTURE.REWARD_SPEED * dt;

      const dx = reward.x - circle.cx;
      const dy = reward.y - circle.cy;
      const rr = (reward.r || FRACTURE.REWARD_RADIUS) + circle.r;

      if (dx * dx + dy * dy <= rr * rr) {
        state.rewards.splice(i, 1);
        scoring.onCollectReward(FRACTURE.REWARD_POINTS);
        uiHud.setScore(scoring.score);
        uiHud.setBest(scoring.best);
        playSfx("score", { gain: 0.82 });
        continue;
      }

      if (reward.x < -40) {
        state.rewards.splice(i, 1);
      }
    }
  }

  function updatePhase(dt) {
    if (state.invulnTimer > 0) {
      state.invulnTimer = Math.max(0, state.invulnTimer - dt);
    }

    if (state.playPhase === "fracture") {
      state.fractureTimer = Math.max(0, state.fractureTimer - dt);
      const denom = Math.max(0.001, FRACTURE.TRANSITION_DURATION);
      state.fractureProgress = 1 - state.fractureTimer / denom;
      if (state.fractureTimer <= 0) {
        enterGlide();
      }
      return;
    }

    if (state.playPhase === "glide") {
      state.glideTimer = Math.max(0, state.glideTimer - dt);
      state.fractureProgress = 1;
      return;
    }

    if (state.playPhase === "reentry") {
      state.reentryTimer = Math.max(0, state.reentryTimer - dt);
      state.fractureProgress = state.reentryTimer / Math.max(0.001, FRACTURE.REENTRY_DURATION);
      if (state.reentryTimer <= 0) {
        finishReentry();
      }
    }
  }

  function crash() {
    // One authoritative collision and score receipt per run.
    if (!owl.alive) return;
    owl.kill();
    if (state.journey) {
      state.journey.crash();
    } else {
      scoring.onCrash();
      handleProgress({ type: "run_end", score: scoring.score });
    }
    playSfx("hit", { gain: 1.0 });

    if (profileDirty) {
      saveProfile(profile);
      profileDirty = false;
    }

    state.mode = "crash";
    state.paused = false;
    applyMusicState();
    state.impactElapsed = 0;
    state.roundFade = 0;
    input.requireFreshPress();
    loop.setPaused(false);
    uiHud.setBest(scoring.best);
  }

  function performFlap() {
    owl.flap();
    playSfx("jump", { gain: 1.0, jitterRate: true });
    if (!state.journey) handleProgress({ type: "flap" });
  }

  function step(dt) {
    if (!foreground || state.mode === "intro" || needsResume) {
      input.consumeJump();
      input.consumePause();
      return;
    }
    if (input.consumePause() && (state.mode === "playing" || state.mode === "ready")) {
      state.paused = !state.paused;
      loop.setPaused(state.paused);
      applyMusicState();
    }

    if (state.mode === "crash") {
      input.consumeJump();
      state.impactElapsed += Math.max(0, dt);
      const transition = roundImpactAt(state.impactElapsed);
      state.roundFade = transition.fade;
      if (transition.restart) beginReady(true);
      return;
    }

    if (state.mode === "ready") {
      // Animate indefinitely without advancing flight physics or obstacles.
      // A fresh player gesture after the reveal is the only launch trigger.
      if (state.paused || dt <= 0) {
        input.requireFreshPress();
        return;
      }
      owl.animT += dt;
      if (state.revealRemaining > 0) {
        input.requireFreshPress();
        state.revealRemaining = Math.max(0, state.revealRemaining - dt);
        if (state.revealRemaining < 1e-9) state.revealRemaining = 0;
        state.roundFade = state.revealRemaining / ROUND_REVEAL_SECONDS;
        return;
      }
      if (input.consumeJump()) {
        state.mode = "playing";
        state.journey?.start();
        state.goTimer = 0.45;
        state.invulnTimer = Math.max(state.invulnTimer, 0.35);
        applyMusicState();
        performFlap();
      }
      return;
    }

    if (state.mode !== "playing") {
      if (state.mode === "menu") {
        input.consumeJump();
        return;
      }
      return;
    }

    if (state.paused || !owl.alive) return;
    if (state.journey) { stepJourney(dt); return; }

    if (input.consumeFlap(dt)) {
      performFlap();
    }

    state.goTimer = Math.max(0, state.goTimer - dt);
    difficulty.update(dt);
    music.setFlightInterval(difficulty.spawnInterval);
    owl.update(dt);
    updatePhase(dt);

    const c = owl.getCircle();

    if (state.playPhase === "glide") {
      updateRewards(dt, c);

      if (c.cy - c.r < 0) {
        owl.y = c.r + 2;
        owl.vy = Math.max(0, owl.vy * 0.25);
      } else if (c.cy + c.r > GAME.BASE_HEIGHT) {
        owl.y = GAME.BASE_HEIGHT - c.r - 2;
        owl.vy = 0;
        beginReentry();
      }
      return;
    }

    spawner.update(dt);

    if (c.cy - c.r < 0) {
      if (state.playPhase === "normal") {
        owl.y = c.r + 2;
        owl.vy = Math.max(0, owl.vy * 0.25);
        return;
      }

      if (state.invulnTimer <= 0) {
        crash();
        return;
      }

      owl.y = c.r + 4;
      owl.vy = Math.max(0, owl.vy * 0.35);
    } else if (c.cy + c.r > GAME.BASE_HEIGHT) {
      if (state.invulnTimer <= 0) {
        crash();
        return;
      }

      owl.y = GAME.BASE_HEIGHT - c.r - 4;
      owl.vy = Math.min(0, owl.vy * 0.35);
    }

    for (const o of spawner.active) {
      if (!o.active) continue;

      const { top, bottom } = o.getRects();

      if (state.invulnTimer <= 0) {
        if (
          circleAabbIntersect(c.cx, c.cy, c.r, top) ||
          circleAabbIntersect(c.cx, c.cy, c.r, bottom)
        ) {
          crash();
          return;
        }
      }

      if (!o.passed && o.x + top.w < c.cx - c.r) {
        o.passed = true;
        scoring.onPassObstacle();
        uiHud.setScore(scoring.score);
        uiHud.setBest(scoring.best);
        playSfx("score", { gain: 1.0 });
        handleProgress({ type: "score", score: scoring.score });
      }
    }
  }

  function stepJourney(dt) {
    if (dt <= 0) return;
    if (input.consumeFlap(dt)) performFlap();
    state.goTimer = Math.max(0, state.goTimer - dt);
    owl.update(dt);
    const journey = state.journey;
    journey.advance(dt);
    let circle = owl.getCircle();
    if (circle.cy + circle.r > GAME.BASE_HEIGHT) {
      crash();
      return;
    }
    if (circle.cy - circle.r < 0) {
      owl.y = circle.r + 2;
      owl.vy = Math.max(0, owl.vy * 0.25);
      circle = owl.getCircle();
    }
    if (!journey.checkEncounters(circle)) {
      crash();
      return;
    }
    if(journey.collectPickups(circle)){
      uiHud.setJourneyDrift(journey.collected.size,journey.pickupTotal);
      playSfx("score",{gain:1.0});
    }
    uiHud.setJourneyProgress(journey.distanceM, journey.route.distanceM);
    const receipt = journey.finishIfReady();
    if (!receipt) return;
    const result = recordJourneyCompletion(journeyProgress, receipt);
    journeyProgress = result.progress;
    state.mode = "arrival";
    state.goTimer = 0;
    input.requireFreshPress();
    applyMusicState();
    uiHud.hide();
    const stages = getJourneyStages(journeyProgress);
    const next = stages[stages.findIndex(item => item.route.id === receipt.stageId) + 1];
    const city=getJourneyCity(journey.route);
    const stamped=getJourneyCityRecords(journeyProgress).find(r=>r.city.id===city.id)?.stamped;
    uiJourney.showArrival(journey.route,next?.unlocked?next.route:null,result.saved,chooseFlight,receipt,stamped);
  }

  function render() {
    renderer.render(state);
    hudEl.style.opacity = String(1 - state.roundFade);
  }

  const loop = new GameLoop(step, render);
  uiMenu.hide();
  uiHud.hide();
  uiOver.hide();
  intro.classList.remove("hidden");
  document.addEventListener("visibilitychange", syncActivity);
  window.addEventListener("pagehide", () => { pageActive = false; syncActivity(); });
  window.addEventListener("pageshow", () => { pageActive = true; syncActivity(); });
  window.addEventListener("owlfly-native-activity", () => {
    nativeActive = window.__owlflyNativeActive !== false;
    syncActivity();
  });
  loop.start();
  syncActivity();
  scheduleIntro();
}

boot();


