// Keyboard and mouse state for the race. Arrow keys and WASD both drive.
'use strict';

function rcMakeInput() {
  const input = {
    keys: {},
    mouseX: 0,
    mouseY: 0,
    mouseClicked: false,
    mouseDown: false,
  };

  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];

  window.addEventListener('keydown', (event) => {
    input.keys[event.key] = true;
    if (GAME_KEYS.includes(event.key)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    input.keys[event.key] = false;
  });
  window.addEventListener('blur', () => {
    input.keys = {};
  });

  return input;
}

/** Steering, throttle and brake from the current keys. */
function rcReadDriveControls(input) {
  const up = input.keys.ArrowUp || input.keys.w || input.keys.W;
  const down = input.keys.ArrowDown || input.keys.s || input.keys.S;
  const left = input.keys.ArrowLeft || input.keys.a || input.keys.A;
  const right = input.keys.ArrowRight || input.keys.d || input.keys.D;
  return {
    throttle: up ? 1 : 0,
    brake: !!down,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

/** True once for a key that was pressed since the last check. */
function rcWasPressed(input, key) {
  if (input.keys[key]) {
    input.keys[key] = false;
    return true;
  }
  return false;
}
