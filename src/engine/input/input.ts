/** Raw visitor intent. Mutable on purpose: it is read every physics step. */
export const input = {
  forward: 0,
  right: 0,
  sprint: false,
  /** Seconds left in which a jump press is still honoured. */
  jumpBuffer: 0,
  yaw: 0,
  /** Camera elevation. Positive looks down. */
  pitch: 0.16,
  zoom: 4.4,
  sensitivity: 1,
};

const held = new Set<string>();

const refresh = () => {
  const on = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0);
  input.forward = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown");
  input.right = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft");
  input.sprint = on("ShiftLeft", "ShiftRight") === 1;
};

export const releaseAll = () => {
  held.clear();
  input.jumpBuffer = 0;
  refresh();
};

export const isMoving = () => input.forward !== 0 || input.right !== 0;

type Bindings = {
  /** True while the visitor controls the character. */
  active: () => boolean;
  onPress: (code: string, event: KeyboardEvent) => void;
  onLockLost: () => void;
  onLook?: () => void;
};

const LOOK = 0.0022;

export function bindInput(canvas: HTMLElement, b: Bindings) {
  let dragging = false;
  let lockedAt = 0;

  const look = (e: MouseEvent) => {
    // Chrome occasionally reports a huge jump when the pointer is re-locked.
    const dx = Math.max(-160, Math.min(160, e.movementX));
    const dy = Math.max(-160, Math.min(160, e.movementY));
    input.yaw -= dx * LOOK * input.sensitivity;
    input.pitch += dy * LOOK * input.sensitivity;
    b.onLook?.();
  };

  const keydown = (e: KeyboardEvent) => {
    if (!e.repeat) b.onPress(e.code, e);
    if (!b.active() || e.metaKey || e.ctrlKey) return;
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.code === "Space" && !e.repeat) input.jumpBuffer = 0.13;
    held.add(e.code);
    refresh();
  };
  const keyup = (e: KeyboardEvent) => {
    held.delete(e.code);
    // macOS never sends keyup for keys released while Command is down.
    if (e.key === "Meta") held.clear();
    refresh();
  };
  const down = () => {
    if (!b.active()) return;
    dragging = true;
    lockPointer(canvas);
  };
  const up = () => (dragging = false);
  const move = (e: MouseEvent) => {
    if (!b.active()) return;
    if (document.pointerLockElement === canvas || dragging) look(e);
  };
  const lock = () => {
    if (document.pointerLockElement) return void (lockedAt = performance.now());
    dragging = false;
    // A lock dropped straight away was the browser refusing it, not the visitor
    // pressing Escape. Carry on: dragging still steers the camera.
    if (performance.now() - lockedAt > 400) b.onLockLost();
  };
  const wheel = (e: WheelEvent) => {
    if (b.active()) input.zoom = Math.max(2.4, Math.min(7.5, input.zoom + e.deltaY * 0.004));
  };

  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", releaseAll);
  window.addEventListener("mouseup", up);
  window.addEventListener("mousemove", move);
  document.addEventListener("pointerlockchange", lock);
  canvas.addEventListener("mousedown", down);
  canvas.addEventListener("wheel", wheel, { passive: true });
  return () => {
    window.removeEventListener("keydown", keydown);
    window.removeEventListener("keyup", keyup);
    window.removeEventListener("blur", releaseAll);
    window.removeEventListener("mouseup", up);
    window.removeEventListener("mousemove", move);
    document.removeEventListener("pointerlockchange", lock);
    canvas.removeEventListener("mousedown", down);
    canvas.removeEventListener("wheel", wheel);
    releaseAll();
  };
}

/** Browsers may refuse the lock. Dragging to look still works when they do. */
export function lockPointer(canvas: HTMLElement | null) {
  if (!canvas || document.pointerLockElement === canvas) return;
  try {
    const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    result?.catch?.(() => {});
  } catch {}
}
