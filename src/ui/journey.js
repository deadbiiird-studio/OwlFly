export class JourneyUI {
  constructor(root) {
    this.el = root;
    this.hide();
  }

  hide() {
    if (this.el.contains(document.activeElement)) document.activeElement.blur();
    this.el.classList.add("hidden");
    this.el.innerHTML = "";
  }

  present(markup, action) {
    this.el.innerHTML = '<section class="journeyPanelInner panel" aria-label="Flight selection">' + markup + '</section>';
    this.el.classList.remove("hidden");
    for (const button of this.el.querySelectorAll("button:not(:disabled)")) {
      const activate = () => action(button.dataset.action);
      button.addEventListener("click", activate);
      button.addEventListener("keydown", event => {
        if (event.code !== "Enter" && event.code !== "Space") return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) activate();
      });
    }
  }

  showSelection(stages, action) {
    this.present(`
      <h2>Choose your flight</h2>
      <button type="button" class="primary journeyChoice" id="journeyEndless" data-action="endless">Endless Flight <small>Fly for your best score</small></button>
      <h3>Journey · San Antonio</h3>
      ${stages.map(({ route, unlocked, completed }, i) => `
        <button type="button" class="journeyChoice" id="journeyStage${i + 1}" data-action="${route.id}" ${unlocked ? "" : "disabled"}>
          ${route.name} <small>${route.distanceM} m · ${completed ? "Completed" : unlocked ? "Ready to fly" : "Locked"}</small>
        </button>`).join("")}
      <button type="button" data-action="home">Back</button>
    `, action);
  }

  showArrival(route, next, saved, action) {
    this.present(`
      <h2 id="journeyArrival">Arrival reached</h2>
      <p>${route.name} · ${route.distanceM} m completed</p>
      ${next ? `<button type="button" class="primary" data-action="${next.id}">Continue to ${next.name}</button>` : "<p>All available routes completed.</p>"}
      ${saved ? "" : '<p role="status">Progress is available this session but could not be saved.</p>'}
      <button type="button" data-action="${route.id}">Fly this route again</button>
      <button type="button" data-action="selection">Choose flight</button>
    `, action);
  }
}
