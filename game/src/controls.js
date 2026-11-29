// Input: pointer events on the canvas become tool gestures, and keys become commands.
// Pointer positions are converted to field coordinates by the renderer, so the tools
// never think about window size. Keyboard: 1-0/Q/E pick tools, Space pauses, S slows
// time, G cycles gravity, C clears the lab back to the current scene.

import { TOOLS } from './tools.js';

const TOOL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'q', 'e'];

export function createControls(canvas, renderer, tools, hooks) {
  let pointing = false;

  function fieldPos(event) {
    const p = renderer.toField(event.clientX, event.clientY);
    return {
      x: Math.max(-80, Math.min(1360, p.x)),
      y: Math.max(-80, Math.min(800, p.y)),
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    pointing = true;
    canvas.setPointerCapture(event.pointerId);
    hooks.onGesture();
    const p = fieldPos(event);
    tools.pointerDown(p.x, p.y);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = fieldPos(event);
    tools.pointerMove(p.x, p.y);
  });

  function release(event) {
    if (!pointing) return;
    pointing = false;
    const p = fieldPos(event);
    tools.pointerUp(p.x, p.y);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    const toolIndex = TOOL_KEYS.indexOf(key);
    if (toolIndex !== -1 && TOOLS[toolIndex]) {
      hooks.onToolKey(TOOLS[toolIndex].id);
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      hooks.onCommand('pause');
    } else if (key === 's') hooks.onCommand('slow');
    else if (key === 'g') hooks.onCommand('gravity');
    else if (key === 'c') hooks.onCommand('clear');
  });

  return {};
}
