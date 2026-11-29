// RUNTUH! — pengendali utama: loop game, status layar, alat yang
// aktif, tantangan yang dimuat, dan jembatan antara kanvas dan tombol
// DOM di sekelilingnya.

import { ARENA, CHALLENGES, ENGINE, TOOLS } from './config.js';
import { explode, stepWorld } from './physics.js';
import { loadChallenge } from './challenges.js';
import { createBall, createBeam, createBox, createWheel, eraseAt, grabbableAt } from './tools.js';
import { bindKeyboard, fitCanvas, makeKeys, makeView, toArena } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = makeView();
const keys = makeKeys();

const titleScreen = document.getElementById('title-screen');
const banner = document.getElementById('banner');
const statusText = document.getElementById('status-text');
const scoreText = document.getElementById('score-text');
const hintText = document.getElementById('hint-text');
const toolButtons = [...document.querySelectorAll('#toolbar .tool')];
const challengeButtons = [...document.querySelectorAll('#topbar .challenge')];

// Status permainan yang hidup di luar dunia fisika.
const game = {
  screen: 'title', // 'title' | 'play'
  paused: false,
  tool: 'beam',
  challengeId: 'free',
  world: null,
  controller: null,
  score: 0,
  message: 'Bangun apa saja.',
  drag: null, // { kind: 'beam'|'box'|'grab', x1, y1, particle }
  shotMode: null,
  lastFrame: 0,
  accumulator: 0,
};

function setStatus(text) {
  game.message = text;
  statusText.textContent = text;
}

function setScore(value) {
  game.score = value;
  scoreText.textContent = `Skor: ${value}`;
}

function setHint(text) {
  hintText.textContent = text;
}

function selectTool(toolId) {
  game.tool = toolId;
  const tool = TOOLS.find((entry) => entry.id === toolId);
  setHint(tool ? tool.hint : '');
  for (const button of toolButtons) {
    button.classList.toggle('active', button.dataset.tool === toolId);
  }
}

function showBanner(text, won) {
  banner.textContent = text;
  banner.classList.remove('hidden', 'win', 'lose');
  banner.classList.add(won ? 'win' : 'lose');
  window.setTimeout(() => banner.classList.add('hidden'), 5000);
}

// Memuat tantangan baru: dunia dibuat ulang dari nol.
function loadChallengeById(id) {
  game.challengeId = id;
  const loaded = loadChallenge(id);
  game.world = loaded.world;
  game.controller = loaded.controller;
  game.drag = null;
  setHint(loaded.controller.hint);
  setStatus(id === 'free' ? 'Bangun apa saja.' : `Tantangan: ${CHALLENGES.find((c) => c.id === id).label}.`);
  for (const button of challengeButtons) {
    button.classList.toggle('active', button.dataset.challenge === id);
  }
}

function startPlaying() {
  game.screen = 'play';
  window.__gameScreen = 'play';
  titleScreen.classList.add('hidden');
}

function togglePause() {
  if (game.screen !== 'play') return;
  game.paused = !game.paused;
  setStatus(game.paused ? 'Jeda. Tekan Spasi untuk lanjut.' : 'Bangun apa saja.');
}

function clearWorld() {
  loadChallengeById(game.challengeId);
  setStatus('Arena dibersihkan.');
}

// Tombol Uji: tiap tantangan menentukan aksinya sendiri.
function runTest() {
  if (game.screen !== 'play') startPlaying();
  game.controller.onTest();
  setStatus('Uji berjalan…');
}

// --- Interaksi pointer di kanvas ---

function pointerPos(event) {
  return toArena(canvas, view, event.clientX, event.clientY);
}

function pointerDown(event) {
  if (game.screen === 'title') {
    startPlaying();
    return;
  }
  if (game.paused) return;
  const pos = pointerPos(event);
  const tool = game.tool;
  if (tool === 'beam' || tool === 'box') {
    game.drag = { kind: tool, x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
  } else if (tool === 'wheel') {
    createWheel(game.world, pos.x, pos.y);
    notePlayerPart();
  } else if (tool === 'ball') {
    createBall(game.world, pos.x, pos.y, 'rubber');
    notePlayerPart();
  } else if (tool === 'steelball') {
    createBall(game.world, pos.x, pos.y, 'steel');
    notePlayerPart();
  } else if (tool === 'blast') {
    explode(game.world, pos.x, pos.y);
  } else if (tool === 'grab') {
    const particle = grabbableAt(game.world, pos.x, pos.y);
    if (particle) {
      game.drag = { kind: 'grab', particle, x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
    }
  } else if (tool === 'erase') {
    if (!eraseAt(game.world, pos.x, pos.y)) setStatus('Tidak ada bagian di sana.');
  }
  canvas.setPointerCapture(event.pointerId);
}

function pointerMove(event) {
  const pos = pointerPos(event);
  if (!game.drag) return;
  game.drag.x2 = pos.x;
  game.drag.y2 = pos.y;
  if (game.drag.kind === 'grab' && game.drag.particle) {
    const p = game.drag.particle;
    const dx = pos.x - game.drag.x1;
    const dy = pos.y - game.drag.y1;
    p.x = pos.x;
    p.y = pos.y;
    p.ox = p.x - dx;
    p.oy = p.y - dy;
    game.drag.x1 = pos.x;
    game.drag.y1 = pos.y;
  }
}

function pointerUp(event) {
  if (!game.drag) return;
  const drag = game.drag;
  game.drag = null;
  if (drag.kind === 'beam') {
    const length = Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1);
    if (length < 12) return;
    createBeam(game.world, drag.x1, drag.y1, drag.x2, drag.y2, 'wood');
    notePlayerPart();
  } else if (drag.kind === 'box') {
    const w = Math.abs(drag.x2 - drag.x1);
    const h = Math.abs(drag.y2 - drag.y1);
    if (w < 10 || h < 10) {
      createBox(game.world, drag.x1, drag.y1, 130, 30);
    } else {
      const cx = (drag.x1 + drag.x2) / 2;
      const cy = (drag.y1 + drag.y2) / 2;
      createBox(game.world, cx, cy, Math.min(220, w), Math.min(220, h));
    }
    notePlayerPart();
  }
}

// Mencatat bagian buatan pemain untuk penilaian tantangan Benteng.
function notePlayerPart() {
  if (game.challengeId !== 'fort' || !game.controller.notePlayerParts) return;
  const ids = game.world.parts.map((part) => part.id);
  game.controller.notePlayerParts(ids);
}

// --- Loop utama: langkah fisika tetap 1/60 detik ---

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - game.lastFrame) / 1000 || 0);
  game.lastFrame = now;
  // Dunia berjalan juga di balik layar judul sebagai latar hidup.
  const simulating = !game.paused && !game.shotMode;
  if (simulating) {
    game.accumulator += dt;
    const drive = keys.driveDir();
    while (game.accumulator >= ENGINE.step) {
      stepWorld(game.world, drive);
      game.accumulator -= ENGINE.step;
    }
    if (game.screen === 'play') {
      const result = game.controller.check();
      if (result) {
        showBanner(result.text, result.won);
        if (result.won) setScore(game.score + 100);
        setStatus(result.text);
      }
    }
  }
  const preview = game.drag && (game.drag.kind === 'beam' || game.drag.kind === 'box')
    ? { type: game.drag.kind, x1: game.drag.x1, y1: game.drag.y1, x2: game.drag.x2, y2: game.drag.y2 }
    : null;
  const guideY = game.challengeId === 'fort' ? ARENA.groundY - 300 : null;
  drawWorld(ctx, game.world, view, preview, guideY);
}

// --- Mode screenshot (?shot=nama&seed=7) ---

function setupShotMode() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return false;
  game.shotMode = shot;
  game.world = stageShot(shot);
  game.screen = 'play';
  window.__gameScreen = 'play';
  if (shot === 'start') {
    game.screen = 'title';
    window.__gameScreen = 'title';
    titleScreen.classList.remove('hidden');
  } else {
    titleScreen.classList.add('hidden');
  }
  drawWorld(ctx, game.world, view, null, null);
  window.__shotReady = true;
  return true;
}

// --- Wiring DOM ---

function resize() {
  const topbar = document.getElementById('topbar');
  const bottombar = document.getElementById('bottombar');
  const availWidth = window.innerWidth;
  const availHeight = window.innerHeight - topbar.offsetHeight - bottombar.offsetHeight;
  fitCanvas(canvas, view, availWidth, availHeight);
}

function bindDom() {
  for (const button of toolButtons) {
    button.addEventListener('click', () => selectTool(button.dataset.tool));
  }
  for (const button of challengeButtons) {
    button.addEventListener('click', () => {
      loadChallengeById(button.dataset.challenge);
      if (game.screen === 'title') startPlaying();
    });
  }
  document.getElementById('btn-test').addEventListener('click', runTest);
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-restart').addEventListener('click', () => loadChallengeById(game.challengeId));
  document.getElementById('btn-clear').addEventListener('click', clearWorld);
  titleScreen.addEventListener('click', startPlaying);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', () => {
    game.drag = null;
  });
  window.addEventListener('resize', resize);
  bindKeyboard(keys, (code) => {
    if (code === 'Space') {
      if (game.screen === 'title') startPlaying();
      else togglePause();
    } else if (code === 'KeyP') {
      togglePause();
    } else if (code === 'KeyR') {
      loadChallengeById(game.challengeId);
    } else if (/^Digit[1-8]$/.test(code)) {
      const index = Number(code.slice(5)) - 1;
      selectTool(TOOLS[index].id);
    }
  });
}

// --- Mulai ---

window.__gameScreen = 'title';
window.__shotReady = false;
bindDom();
resize();
selectTool('beam');
loadChallengeById('free');
if (!setupShotMode()) {
  game.lastFrame = performance.now();
  requestAnimationFrame(frame);
} else {
  // Di mode shot, gambar sekali lagi setelah font/DOM siap supaya
  // jepretan menangkap frame yang sudah final.
  requestAnimationFrame(() => {
    drawWorld(ctx, game.world, view, null, null);
  });
}
