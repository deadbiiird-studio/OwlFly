export class HudUI {
  constructor(rootEl) {
    this.el = rootEl;
    this._pill = null;
    this._muteBtn = null;
    this._toastEl = null;
    this._toastTimer = 0;
    this._onToggleMute = null;
  }

  show({ muted = false, best = 0, journey = null, pickupTotal = 0, skyLabel = "", onToggleMute, onMenu } = {}) {
    clearTimeout(this._toastTimer);
    this._onToggleMute = onToggleMute || null;

    this.el.classList.remove("hidden");
    this.el.innerHTML = `
      <div class="hudBar">
        ${journey ? `<div class="journeyHud">
          <strong>${journey.name}</strong>
          <progress id="journeyProgress" aria-label="Route progress" max="${journey.distanceM}" value="0"></progress>
          <span id="journeyDistance">0 / ${journey.distanceM} m</span>
          ${pickupTotal ? `<span id="journeyDrift">◇ 0 / ${pickupTotal}</span>` : ""}
          ${skyLabel ? `<small class="journeySkyLabel">${skyLabel}</small>` : ""}
        </div>` : `<div class="hudScore">
          <span class="hudLabel">Score</span>
          <strong class="scorePill" id="scorePill">0</strong>
          <span class="hudLabel" id="bestScore" aria-label="Best score">Best ${best}</span>
        </div>`}

        <div class="hudActions">
          <button type="button" class="hudIconBtn hudHomeBtn" id="flightMenuBtn" aria-label="Return to menu">
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="m3 10 9-7 9 7M6 9v12h12V9M10 21v-7h4v7"/>
            </svg>
            <span class="hudHomeLabel">Home</span>
          </button>
          <button type="button" class="hudIconBtn" id="muteBtn" aria-label="Toggle mute">
            ${muted ? "🔇" : "🔊"}
          </button>
        </div>
      </div>

      <div class="toast hidden" id="toast" role="status" aria-live="polite"></div>
    `;

    this._pill = this.el.querySelector("#scorePill");
    this._muteBtn = this.el.querySelector("#muteBtn");
    this._toastEl = this.el.querySelector("#toast");

    this._muteBtn?.addEventListener("click", () => this._onToggleMute?.());
    this.el.querySelector("#flightMenuBtn")?.addEventListener("click", () => onMenu?.());
  }

  setJourneyProgress(distance, target) {
    const progress = this.el.querySelector("#journeyProgress");
    const label = this.el.querySelector("#journeyDistance");
    if (!progress || !label) return;
    const whole = Math.min(target, Math.floor(distance));
    if (progress.value !== whole) {
      progress.value = whole;
      label.textContent = `${whole} / ${target} m`;
    }
  }

  setJourneyDrift(count,total) {
    const label=this.el.querySelector("#journeyDrift");
    if(label)label.textContent=`◇ ${count} / ${total}`;
  }

  setScore(score) {
    if (this._pill) this._pill.textContent = String(score);
  }

  setBest(best) {
    const el = this.el.querySelector("#bestScore");
    if (el) el.textContent = `Best ${best}`;
  }

  setMuted(muted) {
    if (this._muteBtn) this._muteBtn.textContent = muted ? "🔇" : "🔊";
  }

  toast(message, ms = 1700) {
    if (!this._toastEl) return;

    const text = String(message || "").trim();
    if (!text) return;

    this._toastEl.textContent = text;
    this._toastEl.classList.remove("hidden");
    this._toastEl.classList.add("show");

    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      if (!this._toastEl) return;
      this._toastEl.classList.remove("show");
      setTimeout(() => this._toastEl?.classList.add("hidden"), 220);
    }, Math.max(600, ms));
  }

  hide() {
    this.el.classList.add("hidden");
    this.el.innerHTML = "";

    this._pill = null;
    this._muteBtn = null;
    this._toastEl = null;
    clearTimeout(this._toastTimer);
    this._toastTimer = 0;
    this._onToggleMute = null;
  }
}