export type GameMode = "defense";

export class ModeMenu {
  private readonly root: HTMLElement;
  private readonly statusEl: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly onPick: (mode: GameMode) => void,
  ) {
    this.root = root;
    root.innerHTML = `
      <div class="mode-menu-card">
        <p class="mode-menu-kicker">Neighborhood Diamond</p>
        <h1>Play ball</h1>
        <p class="mode-menu-lead">Move your fielders, throw to bases, and get the outs.</p>
        <p class="mode-menu-status" id="mode-status" hidden></p>
        <div class="mode-menu-choices">
          <button type="button" class="mode-choice" data-mode="defense">
            <span class="mode-choice-tag">Ready</span>
            <span class="mode-choice-title">Play</span>
            <span class="mode-choice-copy">Field the ball and make the play.</span>
          </button>
        </div>
      </div>
    `;
    this.statusEl = root.querySelector("#mode-status")!;
    root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode as GameMode;
        this.onPick(mode);
      });
    });
  }

  show() {
    this.root.hidden = false;
  }

  hide() {
    this.root.hidden = true;
  }

  setStatus(text: string | null) {
    this.statusEl.textContent = text ?? "";
    this.statusEl.hidden = !text;
  }
}
