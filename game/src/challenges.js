// Empat tantangan RUNTUH! Setiap pembangun menata adegan awal di dunia
// kosong; setiap tantangan juga tahu apa yang dilakukan tombol Uji dan
// kapan pemain menang atau gagal. Pemeriksaan kemenangan berjalan tiap
// frame dari loop utama lewat `check`.

import { ARENA, COLORS, ENGINE } from './config.js';
import { addStick, makeWorld } from './physics.js';
import { createBall, createBeam, createBox, createWheel, createWrecker } from './tools.js';

// Memberi kecepatan awal yang sama ke semua partikel satu bagian.
function flingPart(world, partId, vx, vy) {
  for (const p of world.particles) {
    if (!p.parts.has(partId)) continue;
    p.ox = p.x - vx * ENGINE.step;
    p.oy = p.y - vy * ENGINE.step;
  }
}

// Mobil sederhana: sasis kotak di atas dua roda yang tersambung as.
function buildCar(world, cx, cy, angle = 0) {
  const chassis = createBox(world, cx, cy, 130, 30, { material: 'wood' });
  if (!chassis) return null;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [];
  for (const p of world.particles) {
    if (p.parts.has(chassis.id)) corners.push(p);
  }
  // Dua sudut bawah sasis (y lokal +15) jadi titik sambung as roda.
  corners.sort((a, b) => {
    const ay = (a.x - cx) * sin + (a.y - cy) * cos;
    const by = (b.x - cx) * sin + (b.y - cy) * cos;
    return by - ay;
  });
  const bottom = corners.slice(0, 2).sort((a, b) => a.x - b.x);
  const wheelSpots = [
    { x: cx - 62, y: cy + 42 },
    { x: cx + 62, y: cy + 42 },
  ];
  const wheels = [];
  for (let i = 0; i < 2; i++) {
    const spot = wheelSpots[i];
    const wheelPart = createWheel(world, spot.x, spot.y);
    if (!wheelPart) continue;
    const wheel = world.particles.find((p) => p.parts.has(wheelPart.id) && p.wheel);
    if (!wheel) continue;
    // Cabut as otomatis yang mungkin tersambung ke tempat lain, lalu
    // pasang as dari sudut bawah sasis ke pusat roda.
    world.sticks = world.sticks.filter(
      (stick) => !(stick.part === wheelPart.id && stick.kind === 'axle'),
    );
    const anchor = bottom[i];
    anchor.parts.add(wheelPart.id);
    addStick(world, anchor, wheel, 'axle', 'steel', wheelPart.id);
    wheels.push(wheel);
  }
  return { chassis, wheels };
}

// Menara kotak merah untuk tantangan runtuhkan: 3-2-1 susun piramid.
function buildRedTower(world, baseX, groundY, boxSize = 62) {
  const rows = [3, 2, 1];
  const boxes = [];
  // Kotak dalam satu baris diberi jarak 16 piksel: sudut-sudut kotak
  // yang bersebelahan tidak boleh lahir di titik yang sama persis —
  // begitu terpisah sedikit, tabrakan partikel-partikelnya saling
  // mendorong keras dan menara buyar ke samping.
  const spacing = boxSize + 16;
  rows.forEach((count, row) => {
    const y = groundY - boxSize / 2 - 5 - row * (boxSize + 8);
    const totalWidth = count * spacing - 16;
    for (let i = 0; i < count; i++) {
      const x = baseX - totalWidth / 2 + boxSize / 2 + i * spacing;
      const box = createBox(world, x, y, boxSize, boxSize, {
        material: 'wood',
        color: COLORS.redBox,
      });
      if (box) boxes.push({ part: box, startX: x, startY: y });
    }
  });
  return boxes;
}

// Adegan bebas: menara merah kecil, mobil, dan bola — langsung bisa
// dimainkan begitu layar judul ditutup.
function buildFreePlay(world) {
  buildRedTower(world, 950, ARENA.groundY - 2, 56);
  buildCar(world, 320, 600, 0);
  createBall(world, 180, 300, 'rubber');
  createBall(world, 640, 200, 'steel');
  return { hint: 'Bangun apa saja. Spasi = mulai / jeda.' };
}

// Tantangan runtuhkan menara: 3 bola perusak tergantung di atas.
function buildTower(world) {
  const boxes = buildRedTower(world, 920, ARENA.groundY - 2, 62);
  const wreckers = [];
  const anchors = [
    [300, 130, 300, 330],
    [520, 110, 520, 320],
    [700, 130, 700, 330],
  ];
  for (const [ax, ay, bx, by] of anchors) {
    const made = createWrecker(world, ax, ay, bx, by);
    if (made) wreckers.push(made);
  }
  const state = { boxes, wreckers, tested: false, result: null };
  return {
    state,
    hint: 'Seret bola perusak lalu lepas. Runtuhkan minimal 80% menara merah.',
    onTest() {
      state.tested = true;
    },
    check() {
      if (state.result) return state.result;
      let down = 0;
      for (const entry of state.boxes) {
        const center = boxCenter(world, entry.part.id);
        if (!center) continue;
        const moved = Math.abs(center.x - entry.startX) > 45 || center.y - entry.startY > 45;
        if (moved) down++;
      }
      if (state.boxes.length > 0 && down / state.boxes.length >= 0.8) {
        state.result = { won: true, text: 'MENARA RUNTUH! Kamu menang.' };
        return state.result;
      }
      return null;
    },
  };
}

// Titik tengah sebuah kotak dari posisi sudut-sudutnya.
function boxCenter(world, partId) {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const p of world.particles) {
    if (p.parts.has(partId)) {
      x += p.x;
      y += p.y;
      n++;
    }
  }
  if (n === 0) return null;
  return { x: x / n, y: y / n };
}

// Tantangan jembatan: ramp baja di kiri jurang, bola emas menunggu di
// atas. Ujung atas ramp dipin supaya tidak jatuh saat bola menggelinding.
function buildBridge(world) {
  const ramp = createBeam(world, 300, 500, 520, 640, 'steel');
  if (ramp) {
    // Pin ujung atas ramp ke tempatnya.
    for (const p of world.particles) {
      if (p.parts.has(ramp.id) && Math.hypot(p.x - 300, p.y - 500) < 4) {
        p.inv = 0;
      }
    }
  }
  const gold = createBall(world, 330, 468, 'gold');
  let goldBall = null;
  let heldInv = 0;
  if (gold) {
    goldBall = gold.ball;
    heldInv = goldBall.inv;
    goldBall.inv = 0; // ditahan sampai tombol Uji ditekan
  }
  const state = { goldBall, heldInv, tested: false, result: null, stillSince: 0 };
  return {
    state,
    hint: 'Bangun jembatan dari balok melintasi jurang, lalu tekan Uji.',
    onTest() {
      if (state.goldBall) {
        state.goldBall.inv = state.heldInv;
        state.tested = true;
      }
    },
    check() {
      if (state.result || !state.tested || !state.goldBall) return state.result;
      const ball = state.goldBall;
      if (ball.x > ARENA.pitRightX + 20 && ball.y > ARENA.groundY - 60) {
        state.result = { won: true, text: 'BOLA EMAS SAMPAI! Jembatanmu berhasil.' };
        return state.result;
      }
      if (ball.y > ARENA.pitFloorY - 24 && ball.x > ARENA.pitX && ball.x < ARENA.pitRightX) {
        state.result = { won: false, text: 'Bola jatuh ke jurang. Coba lagi!' };
        return state.result;
      }
      const speed = Math.hypot(ball.x - ball.ox, ball.y - ball.oy);
      if (speed < 0.15) {
        state.stillSince += ENGINE.step;
        if (state.stillSince > 2) {
          state.result = { won: false, text: 'Bola berhenti di tengah. Perkuat jembatanmu!' };
          return state.result;
        }
      } else {
        state.stillSince = 0;
      }
      return null;
    },
  };
}

// Tantangan benteng: bangun menara setinggi minimal 300 piksel, lalu
// tahan bola perusak yang dijatuhkan 4 detik setelah Uji.
function buildFort(world) {
  const state = {
    tested: false,
    testTime: 0,
    dropped: false,
    dropBall: null,
    settleSince: 0,
    result: null,
    playerParts: new Set(),
  };
  return {
    state,
    hint: 'Bangun menara setinggi garis (300 piksel), lalu tekan Uji.',
    notePlayerParts(partIds) {
      for (const id of partIds) state.playerParts.add(id);
    },
    onTest() {
      state.tested = true;
      state.testTime = world.time;
    },
    check() {
      if (state.result) return state.result;
      if (!state.tested) return null;
      if (!state.dropped && world.time - state.testTime >= 4) {
        const made = createBall(world, 640, 110, 'wrecker');
        if (made) {
          state.dropBall = made.ball;
          state.dropped = true;
        }
      }
      if (!state.dropped || !state.dropBall) return null;
      const ball = state.dropBall;
      const speed = Math.hypot(ball.x - ball.ox, ball.y - ball.oy);
      const landed = ball.y > ARENA.groundY - 60 || speed < 0.3;
      if (!landed) return null;
      state.settleSince += ENGINE.step;
      if (state.settleSince < 3) return null;
      let top = Infinity;
      for (const p of world.particles) {
        let belongs = false;
        for (const id of p.parts) {
          if (state.playerParts.has(id)) {
            belongs = true;
            break;
          }
        }
        if (belongs) top = Math.min(top, p.y);
      }
      if (top <= 400) {
        state.result = { won: true, text: 'BENTENG BERTAHAN! Menaramu tetap berdiri.' };
      } else {
        state.result = { won: false, text: 'Benteng runtuh. Bangun lebih kokoh!' };
      }
      return state.result;
    },
  };
}

// Memuat tantangan ke dunia baru dan mengembalikan pengendalinya.
export function loadChallenge(id) {
  const world = makeWorld();
  let controller = null;
  if (id === 'free') {
    const info = buildFreePlay(world);
    controller = { state: {}, hint: info.hint, onTest() {}, check: () => null };
  } else if (id === 'tower') {
    controller = buildTower(world);
  } else if (id === 'bridge') {
    controller = buildBridge(world);
  } else if (id === 'fort') {
    controller = buildFort(world);
  }
  return { world, controller };
}

export { buildCar, buildFreePlay, buildRedTower, flingPart };
