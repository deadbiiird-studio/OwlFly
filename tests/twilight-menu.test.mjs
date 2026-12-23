import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const file = name => new URL("../" + name, import.meta.url);
const read = name => readFileSync(file(name), "utf8");

test("Twilight entrance has a named wordmark, one native Fly button and the existing start handler", () => {
  const source = read("src/ui/menu.js");
  const entrance = source.split('this.el.innerHTML = `')[1].split('` : `')[0];
  assert.match(entrance, /twilight-wordmark\.svg/);
  assert.match(entrance, /alt="OwlFly"/);
  assert.equal((entrance.match(/<button\b/g) || []).length, 1);
  assert.match(entrance, /id="startBtn">Fly/);
  assert.match(entrance, /<a[^>]+id="privacyLink"[^>]+href="\.\/privacy\.html">Privacy Policy<\/a>/);
  assert.match(read("web/privacy.html"), /<h1>Privacy Policy<\/h1>/);
  assert.match(source, /startBtn\?\.addEventListener\("click", onStart\)/);
  assert.match(source, /classList\.toggle\("twilightMenu", !optionsOnly\)/);
  assert.match(source, /classList\.remove\("twilightMenu"\)/);
  assert.doesNotMatch(entrance, /leaderboard|difficulty|settings/i);
});

test("Twilight art is local, small, responsive and isolated to the entrance", () => {
  const style = read("web/style.css");
  const homeStyle = read("web/home.css");
  for (const asset of ["twilight-wordmark.svg","twilight-scene.svg","twilight-scene-wide.svg","twilight-fly.svg"]) {
    const path = file("web/assets/brand/" + asset);
    assert.ok(existsSync(path), asset);
    assert.ok(statSync(path).size < 16000, asset + " exceeds lightweight vector budget");
    const svg = readFileSync(path, "utf8");
    assert.doesNotMatch(svg, /<script\b|<foreignObject\b|href=["']https?:/i);
    assert.match(svg, /viewBox=/);
  }
  assert.match(style, /#menu\.twilightMenu #startBtn:focus-visible/);
  assert.match(style, /@media \(min-aspect-ratio: 1\/1\)/);
  assert.match(style, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(homeStyle, /twilight-scene-wide\.svg/);
  for (const asset of ["twilight-scene.svg", "twilight-scene-wide.svg"]) {
    assert.doesNotMatch(read("web/assets/brand/" + asset), /animation\s*:|<animate\b/);
  }
});

test("Public website keeps its guide, policy and player entry while sharing Twilight branding", () => {
  const home = read("web/home.html");
  const entrance = home.split('<section class="hero twilightHome"')[1].split("</section>")[0];
  assert.match(entrance, /twilight-wordmark\.svg/);
  assert.match(entrance, /href="\.\/play\.html">Fly/);
  assert.doesNotMatch(entrance, /hero-owl|owl_frame|leaderboard|difficulty/i);
  assert.match(home, /id="how-to-fly"/);
  assert.match(home, /href="\.\/privacy\.html"/);
  assert.match(home, /assets\/icons\/icon-192\.png/);
  assert.match(home, /class="homeIntro" aria-hidden="true"/);
  assert.match(read("web/home.css"), /homeIntroDismiss \.8s both/);
  assert.match(read(".github/workflows/deploy-pages.yml"), /cp web\/index\.html web\/play\.html/);
  assert.equal(JSON.parse(read("capacitor.config.json")).webDir, "web");
});

test("candidate verification and live deployment audit are separate gates", () => {
  const audit = read(".github/workflows/public-site-audit.yml");
  assert.match(audit, /pull_request:/);
  // Both candidate and deployed-site checks must use the current player prompt.
  const ready = read("src/engine/countdown.js").match(/ROUND_READY_LABEL = "[^"]+"/)?.[0];
  assert.ok(ready);
  assert.equal(audit.split(ready).length - 1, 2);
  assert.doesNotMatch(audit, /Tap to start|tap-to-start/);
  assert.doesNotMatch(audit, /^  push:/m);
  assert.match(audit, /candidate:\s+if: github.event_name == 'pull_request'/);
  assert.match(audit, /github.event.workflow_run.conclusion == 'success'/);
  assert.match(audit, /github.event.workflow_run.head_branch == 'main'/);
  assert.match(audit, /github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(audit, /https:\/\/owlfly.app\/assets\/brand\/twilight-wordmark.svg/);
});

test("iOS visual gate checks current Fly control and bundled Twilight assets", () => {
  const recognition = read("ios/ci/recognize-menu.swift");
  assert.match(recognition, /regionOfInterest/);
  assert.match(recognition, /Fly\(\?:/);
  assert.doesNotMatch(recognition, /Start Flight/);
  assert.match(read("ios/ci/simulator.sh"), /recognize-menu.*owlfly-iphone\.png/);
  for (const asset of ["twilight-wordmark","twilight-scene","twilight-scene-wide","twilight-fly"]) {
    assert.ok(read("ios/ci/check-app.sh").includes(asset + ".svg"));
  }
});


test("Sequential splash and decorative menu flight preserve countdown handoff", () => {
  const menu = read("src/ui/menu.js");
  const boot = read("src/app/boot.js");
  const style = read("web/style.css");
  assert.match(menu, /menuFlightTrack" aria-hidden="true"/);
  assert.match(menu, /beginDeparture\(\)/);
  assert.match(menu, /cancelDeparture\(\)/);
  assert.match(menu, /setTimeout\(finish, MENU_DEPARTURE_MS \+ 200\)/);
  assert.match(boot, /await departure;/);
  assert.doesNotMatch(boot, /Promise\.all\(\[spritesReady, soundReady, departure\]\)/);
  assert.match(boot, /uiMenu\.setFlightActive\(active\)/);
  assert.match(boot, /setTimeout\(finishIntro, reduced \? 1200 : 4400\)/);
  assert.doesNotMatch(boot, /introSound\.play|brandName/);
  assert.deepEqual([...boot.matchAll(/--word-index:\d">(\w+)<\/span>/g)].map(m => m[1]), ["From", "A", "Birds", "Eye", "View"]);
  assert.match(style, /brandWordSweep 740ms linear both/);
  assert.match(style, /animation-delay: calc\(550ms \+ var\(--word-index\) \* 740ms\)/);
  assert.match(style, /menuOwlAcross 7s linear infinite/);
  assert.match(style, /menuOwlReturn var\(--menu-return-time, 2000ms\) linear both/);
  assert.match(style, /scaleX\(-1\)/);
  assert.match(style, /prefers-reduced-motion: reduce/);
  assert.match(read("web/home.html"), /class="homeIntro" aria-hidden="true"/);
  assert.doesNotMatch(read("web/home.html"), /From a bird’s-eye view\./);
  for (let i=0; i<3; i++) assert.ok(existsSync(file("web/assets/sprites/owl_frame_" + i + ".png")));
});


test("Privacy and HUD respect both browser safe-area and native Capacitor CSS insets", () => {
  const style = read("web/style.css");
  assert.match(style, /--owl-safe-bottom: max\(env\(safe-area-inset-bottom, 0px\), var\(--safe-area-inset-bottom, 0px\)\)/);
  assert.match(style, /bottom: calc\(var\(--owl-safe-bottom\) \+ 8px\)/);
  assert.match(style, /top: max\(12px, calc\(var\(--owl-safe-top\) \+ 8px\)\)/);
});
