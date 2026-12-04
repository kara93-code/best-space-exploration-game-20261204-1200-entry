// Kitewake Salvage — keyboard and mouse input.
// One job: turn keys and clicks into a clean input state, with edge
// triggers (pressed-once) for lock, release and scan.

export function buildInput(canvas) {
  const keys = new Set();
  const input = {
    thrust: false,
    left: false,
    right: false,
    lockPressed: false,
    releasePressed: false,
    scanPressed: false,
    restartPressed: false,
    startPressed: false,
    mouse: { x: 0, y: 0, down: false },
  };

  const down = (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyE') input.scanPressed = true;
    if (event.code === 'Space') { input.releasePressed = true; event.preventDefault(); }
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'Enter') input.startPressed = true;
  };
  const up = (event) => keys.delete(event.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    input.mouse.down = true;
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
    if (event.button === 0) input.lockPressed = true;
    if (event.button === 2) input.releasePressed = true;
  });
  canvas.addEventListener('pointerup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  input.poll = () => {
    input.thrust = keys.has('KeyW') || keys.has('ArrowUp');
    input.left = keys.has('KeyA') || keys.has('ArrowLeft');
    input.right = keys.has('KeyD') || keys.has('ArrowRight');
  };
  input.clearEdges = () => {
    input.lockPressed = false;
    input.releasePressed = false;
    input.scanPressed = false;
    input.restartPressed = false;
    input.startPressed = false;
  };
  return input;
}
