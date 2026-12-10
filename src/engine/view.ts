export const VIEW_W = 2560;
export const VIEW_H = 1440;
export const VIEW_ASPECT = VIEW_W / VIEW_H;

export function stageScale(frameW: number, frameH: number) {
  const w = Math.max(1, frameW);
  const h = Math.max(1, frameH);
  return Math.min(w / VIEW_W, h / VIEW_H);
}

export function fitStage(stage: HTMLElement, frame: HTMLElement) {
  const w = frame.clientWidth || window.innerWidth;
  const h = frame.clientHeight || window.innerHeight;
  stage.style.transform = `scale(${stageScale(w, h)})`;
}
