// Keyboard and mouse input. Arrow keys / WASD drive, Space is the handbrake,
// Enter confirms, Esc pauses. The mouse drives the menus (car select, buttons)
// and is read as a canvas position the game can hit-test.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keys pressed since the last poll, for menus
  const mouse = { x: 0, y: 0, clicked: false, down: false };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'brake',
    Enter: 'confirm',
    Escape: 'pause',
    KeyR: 'restart',
    KeyM: 'mute',
  };

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
    mouse.clicked = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    // Held-down state, for driving.
    get up() { return keys.has('up'); },
    get down() { return keys.has('down'); },
    get left() { return keys.has('left'); },
    get right() { return keys.has('right'); },
    get brake() { return keys.has('brake'); },
    get mouse() { return mouse; },
    // True once for a key pressed since the last frame; menus consume these.
    wasPressed(action) { return pressed.has(action); },
    // True once for a mouse click since the last frame.
    get clicked() { return mouse.clicked; },
    // Call once per frame after the game has read the input.
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
