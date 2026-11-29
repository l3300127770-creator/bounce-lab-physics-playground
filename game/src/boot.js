// Bounce Lab: boot, the toolbar, and the one loop. The sim advances in fixed 1/60 s
// steps (slowed to a third in slow motion), tools do their per-step work inside the same
// step, impacts become dust and thuds, and the renderer paints what is there.
//
// ?seed=N fixes the colour stream. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.

import { FIELD, GRAVITY, STEP } from './config.js';
import { makeRandom } from './rng.js';
import { createSim } from './engine.js';
import { createParticles } from './fx.js';
import { createSound } from './sound.js';
import { createTools, TOOLS } from './tools.js';
import { createRenderer } from './render.js';
import { createControls } from './controls.js';
import { SCENE_BUILDERS, SCENES, buildTower } from './presets.js';
import { stageShot } from './stage.js';

const MAX_FRAME = 0.25;
const GRAVITY_DIRS = [
  { id: 'down', label: 'Gravity ▼', x: 0, y: 1 },
  { id: 'left', label: 'Gravity ◀', x: -1, y: 0 },
  { id: 'up', label: 'Gravity ▲', x: 0, y: -1 },
  { id: 'right', label: 'Gravity ▶', x: 1, y: 0 },
  { id: 'zero', label: 'Zero-G', x: 0, y: 0 },
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const overlay = document.getElementById('overlay');
const statsEl = document.getElementById('stats');

const random = makeRandom(seed);
const sim = createSim();
const particles = createParticles();
const sound = createSound();
const fx = { particles, sound, random };
const tools = createTools(sim, fx);
const renderer = createRenderer(canvas);

let screen = 'title'; // 'title' | 'play'
let paused = false;
let slowmo = false;
let gravityIndex = 0;
let currentScene = 'tower';
let shake = 0;
let fps = 60;

function announce(message) {
  status.textContent = message;
}

function dynamicCount() {
  let n = 0;
  for (const body of sim.solids) if (!body.isStatic) n += 1;
  return n;
}

function updateStats() {
  const tool = TOOLS.find((t) => t.id === tools.tool);
  statsEl.textContent = `Objects ${dynamicCount()} · ${Math.round(fps)} FPS · Tool: ${tool ? tool.label : ''}`
    + `${paused ? ' · Paused' : ''}${slowmo ? ' · Slow-mo' : ''} · ${GRAVITY_DIRS[gravityIndex].label}`;
}

function loadScene(id) {
  currentScene = id;
  SCENE_BUILDERS[id](sim, random);
  particles.confetti(FIELD.width / 2, 120, random);
  for (const btn of document.querySelectorAll('[data-scene]')) {
    btn.classList.toggle('active', btn.dataset.scene === id);
  }
  announce(`${SCENES.find((s) => s.id === id).label} loaded.`);
  updateStats();
}

function setTool(id) {
  tools.setTool(id);
  for (const btn of document.querySelectorAll('[data-tool]')) {
    btn.classList.toggle('active', btn.dataset.tool === id);
  }
  const tool = TOOLS.find((t) => t.id === id);
  if (tool) announce(`Tool: ${tool.label}.`);
  updateStats();
}

function setGravity(index) {
  gravityIndex = ((index % GRAVITY_DIRS.length) + GRAVITY_DIRS.length) % GRAVITY_DIRS.length;
  const dir = GRAVITY_DIRS[gravityIndex];
  sim.gravity.x = dir.x * GRAVITY;
  sim.gravity.y = dir.y * GRAVITY;
  for (const body of sim.solids) sim.wake(body);
  for (const btn of document.querySelectorAll('[data-gravity]')) {
    btn.classList.toggle('active', btn.dataset.gravity === dir.id);
  }
  announce(dir.label);
  updateStats();
}

function startPlaying() {
  if (screen === 'play') return;
  screen = 'play';
  overlay.classList.add('hidden');
  sound.unlock();
  announce('Bounce Lab. Pick a tool and build something.');
}

function buildToolbar() {
  const toolsEl = document.getElementById('tools');
  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool-btn';
    btn.dataset.tool = tool.id;
    btn.title = tool.label;
    btn.innerHTML = `<span class="glyph">${tool.glyph}</span><span class="tool-label">${tool.label}</span>`;
    btn.addEventListener('click', () => { sound.unlock(); sound.click(); setTool(tool.id); });
    toolsEl.appendChild(btn);
  }
  const scenesEl = document.getElementById('scenes');
  const shortNames = { tower: 'Tower', domino: 'Dominoes', pyramid: 'Pyramid', cradle: 'Cradle', empty: 'Empty' };
  for (const scene of SCENES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scene-btn';
    btn.dataset.scene = scene.id;
    btn.textContent = shortNames[scene.id] || scene.label;
    btn.title = scene.label;
    btn.addEventListener('click', () => { sound.unlock(); startPlaying(); loadScene(scene.id); });
    scenesEl.appendChild(btn);
  }
  const gravityEl = document.getElementById('gravity');
  GRAVITY_DIRS.forEach((dir, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn';
    btn.dataset.gravity = dir.id;
    btn.title = dir.label;
    btn.textContent = dir.id === 'zero' ? '0' : dir.label.split(' ')[1];
    btn.addEventListener('click', () => { sound.unlock(); setGravity(index); });
    gravityEl.appendChild(btn);
  });
  document.getElementById('pause-btn').addEventListener('click', () => togglePause());
  document.getElementById('slow-btn').addEventListener('click', () => toggleSlow());
  document.getElementById('start-btn').addEventListener('click', () => startPlaying());
  overlay.addEventListener('pointerdown', (event) => {
    if (event.target === overlay) startPlaying();
  });
}

function togglePause() {
  paused = !paused;
  document.getElementById('pause-btn').textContent = paused ? '▶' : '⏸';
  document.getElementById('pause-btn').classList.toggle('active', paused);
  announce(paused ? 'Paused.' : 'Playing.');
  updateStats();
}

function toggleSlow() {
  slowmo = !slowmo;
  document.getElementById('slow-btn').classList.toggle('active', slowmo);
  announce(slowmo ? 'Slow motion.' : 'Normal speed.');
  updateStats();
}

function runShot(name) {
  screen = 'play';
  const showTitle = stageShot(name, sim, fx);
  if (showTitle) {
    screen = 'title';
    overlay.classList.remove('hidden');
    // The cover shot parks the title card in the corner, so the built tower, the crane
    // and the swinging boulder all stay in frame beside it.
    document.body.classList.add('shot-title');
  } else {
    overlay.classList.add('hidden');
  }
  currentScene = name === 'play' ? 'domino' : 'tower';
  for (const btn of document.querySelectorAll('[data-scene]')) {
    btn.classList.toggle('active', btn.dataset.scene === currentScene);
  }
  setTool('ball');
  updateStats();
  let painted = 0;
  function paint() {
    renderer.draw({ sim, particles, tools, now: 0, shakeX: 0, shakeY: 0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  buildToolbar();
  buildTower(sim, random);
  for (const btn of document.querySelectorAll('[data-scene]')) {
    btn.classList.toggle('active', btn.dataset.scene === 'tower');
  }
  setTool('ball');
  setGravity(0);
  updateStats();

  createControls(canvas, renderer, tools, {
    onGesture() {
      if (screen === 'title') startPlaying();
    },
    onToolKey(id) { setTool(id); },
    onCommand(command) {
      if (command === 'pause') togglePause();
      else if (command === 'slow') toggleSlow();
      else if (command === 'gravity') setGravity(gravityIndex + 1);
      else if (command === 'clear') loadScene(currentScene);
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play' && !paused) togglePause();
  });

  let accumulator = 0;
  let last = performance.now();
  let statTimer = 0;

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    if (frameSeconds > 0) fps = fps * 0.92 + (1 / Math.max(frameSeconds, 0.0001)) * 0.08;
    accumulator += frameSeconds * (slowmo ? 0.35 : 1);
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      if (!paused) {
        shake += tools.update(STEP);
        sim.step(STEP);
        for (const hit of sim.hits) {
          particles.puff(hit.x, hit.y, hit.strength, random);
          if (screen === 'play') sound.thud(hit.strength);
        }
        particles.update(STEP);
      }
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 8) accumulator = 0;
    shake *= Math.pow(0.0015, frameSeconds); // fast decay
    if (shake < 0.05) shake = 0;
    const shakeX = (Math.random() * 2 - 1) * shake;
    const shakeY = (Math.random() * 2 - 1) * shake;
    renderer.draw({ sim, particles, tools, now: nowMs / 1000, shakeX, shakeY });
    statTimer += frameSeconds;
    if (statTimer > 0.25) {
      statTimer = 0;
      updateStats();
    }
  }
  requestAnimationFrame(frame);
}

if (shot) {
  buildToolbar();
  runShot(shot);
} else {
  runGame();
}
