// Pementasan screenshot: empat adegan yang dijalankan dari kode game
// sendiri di Chromium asli. Setiap shot membangun dunianya, menjalankan
// fisika secara sinkron sejumlah langkah, lalu memberi tahu alat
// screenshot lewat window.__shotReady.
//
// Trik pementasan yang penting: adegan aksi (runtuh, jembatan) menahan
// dulu bola perusaknya dalam keadaan pin, membiarkan dunia tenang,
// baru melepasnya menjelang akhir hitungan — supaya saat jepretan
// diambil aksinya masih segar, bukan sudah selesai dan mengendap.

import { ARENA, COLORS, ENGINE } from './config.js';
import { addPart, addParticle, addStick, makeWorld, stepWorld } from './physics.js';
import {
  buildFreePlay,
  buildRedTower,
} from './challenges.js';
import {
  createBall,
  createBeam,
  createBox,
  createWheel,
} from './tools.js';

// Menjalankan fisika sejumlah langkah tanpa menggambar.
function runSteps(world, steps, driveDir = 0) {
  for (let i = 0; i < steps; i++) stepWorld(world, driveDir);
}

// Memberi kecepatan awal (piksel per detik) ke satu partikel.
function setVelocity(particle, vx, vy) {
  particle.ox = particle.x - vx * ENGINE.step;
  particle.oy = particle.y - vy * ENGINE.step;
}

// Shot 1 — layar judul di atas dunia Pasir Bebas yang sudah berjalan
// 4 detik sebagai latar hidup.
function stageStart(world) {
  buildFreePlay(world);
  runSteps(world, 240);
}

// Shot 2 — menara merah plus bola perusak. Menara diposisikan di
// x 1150 supaya busur bola (dilepas dari 740,320 dengan kecepatan 650
// ke kanan dan 60 ke atas) menabrak sudut atas menara saat menukik.
// Bola ditahan dulu 102 langkah, baru dilepas, lalu dunia berjalan 54
// langkah lagi (total 2,6 detik): menara sedang runtuh dan bola
// terlihat di kanan saat jepretan diambil.
function stageCollapse(world) {
  buildRedTower(world, 1150, ARENA.groundY - 2, 62);
  const made = createBall(world, 740, 320, 'wrecker');
  if (!made) return;
  const ball = made.ball;
  // Bola perusak di shot ini dibuat ekstra berat supaya menembus
  // kotak atas dan meruntuhkan menara, bukan berhenti di takiknya.
  ball.inv = 1 / 300;
  const held = ball.inv;
  ball.inv = 0;
  runSteps(world, 102);
  ball.inv = held;
  setVelocity(ball, 650, -60);
  runSteps(world, 54);
}

// Shot 3 — mobil yang sudah di udara di atas jurang. Sasis kotak
// 130x30 miring -0,25 radian, roda di bawahnya tersambung as lewat
// sambungan otomatis ke sudut bawah sasis, seluruh mobil diberi
// kecepatan awal yang sama. Ramp baja dipin di kiri bawah.
function stageVehicle(world) {
  const ramp = createBeam(world, 240, 660, 560, 494, 'steel');
  if (ramp) {
    for (const p of world.particles) {
      if (p.parts.has(ramp.id)) p.inv = 0;
    }
  }
  const chassis = createBox(world, 580, 360, 130, 30, { angle: -0.25 });
  if (!chassis) return;
  const wheels = [];
  for (const spot of [{ x: 515, y: 410 }, { x: 645, y: 378 }]) {
    const made = createWheel(world, spot.x, spot.y);
    if (!made) continue;
    const wheel = world.particles.find((p) => p.parts.has(made.id) && p.wheel);
    if (wheel) wheels.push(wheel);
  }
  const carParticles = world.particles.filter(
    (p) => p.parts.has(chassis.id) || wheels.includes(p),
  );
  for (const p of carParticles) setVelocity(p, 400, -150);
  runSteps(world, 27);
}

// Shot 4 — adegan Jembatan: tiga balok kayu membentang di atas jurang
// dengan ujung luar dipin ke tanah di bibir jurang. Bola emas ditahan
// 120 langkah, baru dilepas dengan kecepatan 320 ke kanan dan 30 ke
// atas, lalu berjalan 70 langkah: bola masih menggelinding di atas deck
// yang melengkung saat jepretan diambil.
function stageBridge(world) {
  // Ramp baja di kiri, ujung atas dipin.
  const ramp = createBeam(world, 300, 500, 520, 640, 'steel');
  if (ramp) {
    for (const p of world.particles) {
      if (p.parts.has(ramp.id) && Math.hypot(p.x - 300, p.y - 500) < 4) {
        p.inv = 0;
      }
    }
  }
  // Deck tiga balok, ujung luar dipin ke bibir jurang.
  const deck = addPart(world, 'beam', COLORS.wood);
  const leftPin = addParticle(world, 510, 664, {
    radius: 5,
    material: 'wood',
    pinned: true,
    partId: deck.id,
  });
  const midA = addParticle(world, 615, 668, {
    radius: 5,
    material: 'wood',
    invMass: 1 / 8,
    partId: deck.id,
  });
  const midB = addParticle(world, 720, 668, {
    radius: 5,
    material: 'wood',
    invMass: 1 / 8,
    partId: deck.id,
  });
  const rightPin = addParticle(world, 790, 664, {
    radius: 5,
    material: 'wood',
    pinned: true,
    partId: deck.id,
  });
  if (leftPin && midA) addStick(world, leftPin, midA, 'wood', 'wood', deck.id);
  if (midA && midB) addStick(world, midA, midB, 'wood', 'wood', deck.id);
  if (midB && rightPin) addStick(world, midB, rightPin, 'wood', 'wood', deck.id);

  const gold = createBall(world, 330, 468, 'gold');
  if (!gold) return;
  const ball = gold.ball;
  const held = ball.inv;
  ball.inv = 0;
  runSteps(world, 120);
  ball.inv = held;
  setVelocity(ball, 320, -30);
  runSteps(world, 70);
}

export function stageShot(name) {
  const world = makeWorld();
  if (name === 'collapse') stageCollapse(world);
  else if (name === 'vehicle') stageVehicle(world);
  else if (name === 'bridge') stageBridge(world);
  else stageStart(world);
  return world;
}
