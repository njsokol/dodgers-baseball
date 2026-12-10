import { isAdminEnabled, setAdminEnabled, subscribeAdmin } from "../tune/visualTune";

export interface RunningHudHandlers {
  onSwing: () => void;
  onNext: () => void;
  onBackToMenu: () => void;
  onMute: (on: boolean) => void;
  onHints: (on: boolean) => void;
  onStick: (x: number, y: number) => void;
}

export class RunningHud {
  private readonly coachEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly callEl: HTMLElement;
  private readonly callText: HTMLElement;
  private readonly swingBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly gearBtn: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly fullscreenBtn: HTMLButtonElement;
  private readonly knob: HTMLElement;
  private readonly stick: HTMLElement;
  private settingsOpen = false;
  private callTimer = 0;
  private stickId: number | null = null;

  constructor(
    root: HTMLElement,
    private readonly handlers: RunningHudHandlers,
  ) {
    root.innerHTML = `
      <div class="scoreboard tr" aria-live="polite">
        <span class="scoreboard-label">Score</span>
        <span class="scoreboard-value" id="score">0</span>
      </div>
      <div class="coach" id="coach"></div>
      <div class="call-stamp" id="call" hidden><span id="call-text"></span></div>
      <div class="stick interactive" id="stick" aria-label="Move">
        <div class="stick-knob" id="stick-knob"></div>
      </div>
      <button type="button" class="swing-btn interactive" id="swing" hidden>Swing</button>
      <div class="dock interactive">
        <button class="next-btn" id="next" type="button" hidden aria-label="Next play">
          <span class="next-icon" aria-hidden="true"></span>
        </button>
        <button class="gear-btn" id="gear" type="button" aria-label="Settings">
          <span class="gear-icon"></span>
        </button>
      </div>
      <div class="settings interactive" id="settings" hidden>
        <p class="hint">Tap the ball to swing, then run through first.</p>
        <label class="check"><input id="hints" type="checkbox" checked /> Coach path hints</label>
        <label class="check"><input id="mute" type="checkbox" /> Mute</label>
        <label class="check"><input id="admin" type="checkbox" /> Tune sizes (admin)</label>
        <button id="fullscreen" type="button" class="fullscreen-btn">Enter full screen</button>
        <button id="back-menu" type="button" class="menu-btn">Back to menu</button>
      </div>
    `;

    this.coachEl = root.querySelector("#coach")!;
    this.scoreEl = root.querySelector("#score")!;
    this.callEl = root.querySelector("#call")!;
    this.callText = root.querySelector("#call-text")!;
    this.swingBtn = root.querySelector("#swing")!;
    this.nextBtn = root.querySelector("#next")!;
    this.gearBtn = root.querySelector("#gear")!;
    this.panel = root.querySelector("#settings")!;
    this.fullscreenBtn = root.querySelector("#fullscreen")!;
    this.knob = root.querySelector("#stick-knob")!;
    this.stick = root.querySelector("#stick")!;

    this.swingBtn.addEventListener("click", () => this.handlers.onSwing());
    this.nextBtn.addEventListener("click", () => this.handlers.onNext());
    this.gearBtn.addEventListener("click", () => this.setSettingsOpen(!this.settingsOpen));
    root.querySelector("#back-menu")!.addEventListener("click", () => {
      this.setSettingsOpen(false);
      this.handlers.onBackToMenu();
    });
    this.fullscreenBtn.addEventListener("click", () => {
      void this.toggleFullscreen();
    });
    document.addEventListener("fullscreenchange", () => this.syncFullscreenState());
    root.querySelector("#hints")!.addEventListener("change", (e) => {
      this.handlers.onHints((e.target as HTMLInputElement).checked);
    });
    root.querySelector("#mute")!.addEventListener("change", (e) => {
      this.handlers.onMute((e.target as HTMLInputElement).checked);
    });
    const admin = root.querySelector("#admin") as HTMLInputElement;
    admin.checked = isAdminEnabled();
    admin.addEventListener("change", () => setAdminEnabled(admin.checked));
    subscribeAdmin((on) => {
      admin.checked = on;
    });
    this.bindStick();
    this.syncFullscreenState();

    document.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.settingsOpen) return;
        const t = e.target as Node | null;
        if (!t) return;
        if (this.panel.contains(t) || this.gearBtn.contains(t)) return;
        const el = t instanceof Element ? t : t.parentElement;
        if (el?.closest(".admin-panel")) return;
        this.setSettingsOpen(false);
      },
      true,
    );
  }

  setScore(value: number) {
    this.scoreEl.textContent = String(value);
  }

  setCoach(text: string | null) {
    this.coachEl.textContent = text ?? "";
    this.coachEl.classList.toggle("show", Boolean(text));
  }

  setSwingVisible(on: boolean) {
    this.swingBtn.hidden = !on;
  }

  setNextVisible(on: boolean) {
    this.nextBtn.hidden = !on;
  }

  showCall(kind: "safe" | "out" | "double", label?: string) {
    window.clearTimeout(this.callTimer);
    this.callEl.hidden = false;
    this.callEl.className = `call-stamp show ${kind}`;
    this.callText.textContent =
      label ?? (kind === "double" ? "GO TWO!" : kind === "out" ? "OUT!" : "SAFE!");
    this.callTimer = window.setTimeout(() => {
      this.callEl.classList.add("fade");
      this.callTimer = window.setTimeout(() => {
        this.callEl.hidden = true;
        this.callEl.className = "call-stamp";
      }, 400);
    }, 2200);
  }

  clearCall() {
    window.clearTimeout(this.callTimer);
    this.callEl.hidden = true;
    this.callEl.className = "call-stamp";
  }

  private bindStick() {
    const setFrom = (e: PointerEvent) => {
      const r = this.stick.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      const max = Math.max(24, r.width / 2 - 55);
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.handlers.onStick(dx / max, -dy / max);
    };
    const clear = () => {
      this.stickId = null;
      this.knob.style.transform = "translate(0, 0)";
      this.handlers.onStick(0, 0);
    };
    this.stick.addEventListener("pointerdown", (e) => {
      this.stickId = e.pointerId;
      this.stick.setPointerCapture(e.pointerId);
      setFrom(e);
      e.stopPropagation();
    });
    this.stick.addEventListener("pointermove", (e) => {
      if (this.stickId !== e.pointerId) return;
      setFrom(e);
    });
    this.stick.addEventListener("pointerup", clear);
    this.stick.addEventListener("pointercancel", clear);
  }

  private setSettingsOpen(on: boolean) {
    this.settingsOpen = on;
    this.panel.hidden = !on;
  }

  private async toggleFullscreen() {
    const rootEl = document.documentElement as HTMLElement & {
      requestFullscreen?: () => Promise<void>;
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const doc = document as Document & {
      fullscreenElement?: Element | null;
      webkitFullscreenElement?: Element | null;
      exitFullscreen?: () => Promise<void>;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const isActive = !!doc.fullscreenElement || !!doc.webkitFullscreenElement;
    try {
      if (isActive) {
        await (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(document);
        return;
      }
      await (rootEl.requestFullscreen ?? rootEl.webkitRequestFullscreen)?.call(rootEl);
    } catch {
      /* gesture required */
    }
  }

  private syncFullscreenState() {
    const isActive =
      !!document.fullscreenElement ||
      !!(document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
    this.fullscreenBtn.textContent = isActive ? "Exit full screen" : "Enter full screen";
  }
}
