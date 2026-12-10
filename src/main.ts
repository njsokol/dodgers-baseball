import { Game } from "./engine/Game";
import { fitStage } from "./engine/view";
import { registerServiceWorker } from "./sw/register";
import { ModeMenu } from "./ui/modeMenu";
import { mountAdminPanel, setAdminGameVisible } from "./ui/adminPanel";
import { hasPlayerModel, preloadGameModels } from "./world/loadModels";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hud = document.querySelector<HTMLElement>("#hud");
const frame = document.querySelector<HTMLElement>("#frame");
const stage = document.querySelector<HTMLElement>("#stage");
const menuRoot = document.querySelector<HTMLElement>("#mode-menu");
if (!canvas || !hud || !frame || !stage || !menuRoot) {
  throw new Error("Missing #game, #hud, #frame, #stage, or #mode-menu");
}

const canvasEl = canvas;
const hudEl = hud;
const frameEl = frame;
const stageEl = stage;
const menuEl = menuRoot;

function layout() {
  fitStage(stageEl, frameEl);
}

layout();
requestAnimationFrame(layout);
window.addEventListener("resize", layout);
window.visualViewport?.addEventListener("resize", layout);
window.visualViewport?.addEventListener("scroll", layout);
window.addEventListener("orientationchange", () => requestAnimationFrame(layout));
for (const ev of ["fullscreenchange", "webkitfullscreenchange", "mozfullscreenchange", "MSFullscreenChange"]) {
  document.addEventListener(ev, () => requestAnimationFrame(layout));
}
if (typeof ResizeObserver !== "undefined") {
  const ro = new ResizeObserver(() => layout());
  ro.observe(frameEl);
}

let autoFullscreenAttempted = false;
function triggerAutoFullscreen() {
  if (autoFullscreenAttempted) return;
  autoFullscreenAttempted = true;

  const rootEl = document.documentElement as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void>;
    msRequestFullscreen?: () => Promise<void>;
    mozRequestFullScreen?: () => Promise<void>;
  };
  const request =
    rootEl.requestFullscreen ??
    rootEl.webkitRequestFullscreen ??
    rootEl.msRequestFullscreen ??
    rootEl.mozRequestFullScreen;

  if (!request) return;
  request.call(rootEl).catch(() => {
    // Browsers block fullscreen unless it comes from a user gesture.
  });
}

const captureFirstInteraction = (event: Event) => {
  if (autoFullscreenAttempted) return;
  if (!(event.target instanceof Element)) return;
  const interactive = event.target.closest?.("button, input, canvas, .interactive");
  if (!interactive) return;
  triggerAutoFullscreen();
};

document.addEventListener("pointerdown", captureFirstInteraction, { once: true });
document.addEventListener("touchstart", captureFirstInteraction, { once: true });
document.addEventListener("keydown", captureFirstInteraction, { once: true });

document.addEventListener(
  "touchmove",
  (e) => {
    const el = e.target as HTMLElement | null;
    if (el?.closest?.(".settings, .admin-panel")) return;
    e.preventDefault();
  },
  { passive: false },
);
document.addEventListener("gesturestart", (e) => {
  e.preventDefault();
});

let defenseGame: Game | null = null;

async function showDefense() {
  await preloadGameModels();
  if (defenseGame && defenseGame.usesPlayerModel !== hasPlayerModel()) {
    defenseGame.dispose();
    defenseGame = null;
  }
  menu.hide();
  canvasEl.hidden = false;
  hudEl.hidden = false;
  if (!defenseGame) defenseGame = new Game(canvasEl, hudEl, showMenu);
  defenseGame.start();
  setAdminGameVisible(true);
}

function showMenu() {
  defenseGame?.stop();
  canvasEl.hidden = true;
  hudEl.hidden = true;
  setAdminGameVisible(false);
  menu.show();
}

mountAdminPanel(stageEl);

const menu = new ModeMenu(menuEl, () => {
  void showDefense();
});

registerServiceWorker();
menu.setStatus("Loading Mixamo players… this can take a bit.");
void preloadGameModels()
  .then(() => {
    menu.setStatus(
      hasPlayerModel() ? null : "Mixamo files did not load — using the built-in players.",
    );
  })
  .catch(() => {
    menu.setStatus("Mixamo files did not load — using the built-in players.");
  });
