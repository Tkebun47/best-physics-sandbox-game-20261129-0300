// Pembangun bagian-bagian game: balok, kotak, roda, bola, dan bola
// perusak. Setiap bagian didaftarkan sebagai satu "part" supaya alat
// Hapus bisa mencabutnya utuh, dan supaya tantangan bisa menghitung
// bagian merah yang sudah jatuh.

import { ARENA, COLORS, ENGINE, MATERIALS, STICK_KINDS } from './config.js';
import { addParticle, addPart, addStick, explode, massFor, removePart } from './physics.js';

// Partikel bebas terdekat dari sebuah titik, untuk tempelan ujung balok.
export function nearestParticle(world, x, y, radius, excludeId = -1) {
  let best = null;
  let bestDist = radius;
  for (const p of world.particles) {
    if (p.id === excludeId) continue;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

// Satu ujung balok: tempel ke partikel bebas terdekat, atau buat
// partikel baru kalau tidak ada yang cukup dekat.
function beamEnd(world, x, y, partId, material) {
  const snap = nearestParticle(world, x, y, ENGINE.snapRadius);
  if (snap) {
    snap.parts.add(partId);
    return snap;
  }
  const length = 60;
  const particle = addParticle(world, x, y, {
    radius: 5,
    material,
    invMass: massFor(material, length * STICK_KINDS.wood.thickness),
    partId,
  });
  return particle;
}

// Balok kayu atau baja: satu tongkat antara dua ujung.
export function createBeam(world, x1, y1, x2, y2, material = 'wood') {
  if (world.particles.length + 2 > ENGINE.maxParticles) return null;
  const part = addPart(world, 'beam', material === 'steel' ? COLORS.steel : COLORS.wood);
  const a = beamEnd(world, x1, y1, part.id, material);
  const b = beamEnd(world, x2, y2, part.id, material);
  if (!a || !b || a === b) {
    removePart(world, part.id);
    return null;
  }
  addStick(world, a, b, material, material, part.id);
  return part;
}

// Kotak: 4 partikel sudut dan 6 tongkat rigid (4 sisi + 2 diagonal).
// Semua tongkatnya rigid, jadi kotak tidak pernah remuk — hanya jatuh
// atau bergeser, supaya menara tetap terbaca dan mobil tidak tercabik.
export function createBox(world, cx, cy, w, h, opts = {}) {
  if (world.particles.length + 4 > ENGINE.maxParticles) return null;
  const material = opts.material ?? 'wood';
  const color = opts.color ?? COLORS.wood;
  const angle = opts.angle ?? 0;
  const part = addPart(world, 'box', color);
  const hw = w / 2;
  const hh = h / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cornerMass = massFor(material, (w * h) / 4);
  const corners = [];
  for (const [lx, ly] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    const particle = addParticle(world, x, y, {
      radius: 7,
      material,
      invMass: cornerMass,
      partId: part.id,
    });
    if (!particle) {
      removePart(world, part.id);
      return null;
    }
    corners.push(particle);
  }
  const [tl, tr, br, bl] = corners;
  addStick(world, tl, tr, 'rigid', material, part.id);
  addStick(world, tr, br, 'rigid', material, part.id);
  addStick(world, br, bl, 'rigid', material, part.id);
  addStick(world, bl, tl, 'rigid', material, part.id);
  addStick(world, tl, br, 'rigid', material, part.id);
  addStick(world, tr, bl, 'rigid', material, part.id);
  return part;
}

// Roda: satu partikel berputar. Kalau ada partikel lain (misalnya sudut
// sasis) dalam jangkauan, roda otomatis tersambung lewat tongkat axle
// yang tidak bisa putus.
export function createWheel(world, x, y) {
  if (world.particles.length + 1 > ENGINE.maxParticles) return null;
  const part = addPart(world, 'wheel', COLORS.wheel);
  const radius = 22;
  const wheel = addParticle(world, x, y, {
    radius,
    material: 'steel',
    invMass: massFor('steel', radius * radius),
    wheel: true,
    partId: part.id,
  });
  if (!wheel) {
    removePart(world, part.id);
    return null;
  }
  const joint = nearestParticle(world, x, y, 46, wheel.id);
  if (joint) {
    joint.parts.add(part.id);
    addStick(world, joint, wheel, 'axle', 'steel', part.id);
  }
  return part;
}

// Bola: karet yang memantul, baja berat, atau emas untuk tantangan.
export function createBall(world, x, y, kind = 'rubber') {
  if (world.particles.length + 1 > ENGINE.maxParticles) return null;
  const specs = {
    rubber: { radius: 16, material: 'rubber', color: COLORS.rubber },
    steel: { radius: 18, material: 'steel', color: COLORS.steelDark },
    gold: { radius: 16, material: 'steel', color: COLORS.gold },
    wrecker: { radius: 30, material: 'steel', color: COLORS.steelDark },
  };
  const spec = specs[kind] ?? specs.rubber;
  const part = addPart(world, kind === 'gold' ? 'goldball' : 'ball', spec.color);
  const ball = addParticle(world, x, y, {
    radius: spec.radius,
    material: spec.material,
    invMass: massFor(spec.material, spec.radius * spec.radius),
    partId: part.id,
  });
  if (!ball) {
    removePart(world, part.id);
    return null;
  }
  return { part, ball };
}

// Bola perusak: bola baja berat digantung tali dari titik tetap.
// Jangkarnya partikel pin (massa tak hingga) sehingga tali menggantung.
export function createWrecker(world, anchorX, anchorY, ballX, ballY) {
  if (world.particles.length + 2 > ENGINE.maxParticles) return null;
  const part = addPart(world, 'wrecker', COLORS.steelDark);
  const anchor = addParticle(world, anchorX, anchorY, {
    radius: 4,
    material: 'rope',
    pinned: true,
    partId: part.id,
  });
  const ball = addParticle(world, ballX, ballY, {
    radius: 30,
    material: 'steel',
    invMass: massFor('steel', 30 * 30),
    partId: part.id,
  });
  if (!anchor || !ball) {
    removePart(world, part.id);
    return null;
  }
  addStick(world, anchor, ball, 'rope', 'rope', part.id);
  return { part, anchor, ball };
}

// Mencari bagian yang diklik untuk alat Hapus: partikel terdekat dulu,
// kalau tidak ada, tongkat terdekat.
export function eraseAt(world, x, y) {
  let bestPart = null;
  let bestDist = 30;
  for (const p of world.particles) {
    if (p.inv === 0 && p.parts.size === 0) continue;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < bestDist + p.r && dist - p.r < bestDist) {
      const partId = [...p.parts][0];
      if (partId !== undefined) {
        bestPart = partId;
        bestDist = dist - p.r;
      }
    }
  }
  if (bestPart === null) {
    let stickDist = 14;
    for (const stick of world.sticks) {
      if (!stick.alive) continue;
      const near = closestOnStickPoint(x, y, stick);
      const dist = Math.hypot(x - near.x, y - near.y);
      if (dist < stickDist) {
        stickDist = dist;
        bestPart = stick.part;
      }
    }
  }
  if (bestPart === null) return false;
  removePart(world, bestPart);
  return true;
}

function closestOnStickPoint(x, y, stick) {
  const dx = stick.b.x - stick.a.x;
  const dy = stick.b.y - stick.a.y;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((x - stick.a.x) * dx + (y - stick.a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: stick.a.x + dx * t, y: stick.a.y + dy * t };
}

// Partikel terdekat untuk alat Pegang (yang bisa digerakkan saja).
export function grabbableAt(world, x, y) {
  let best = null;
  let bestDist = 36;
  for (const p of world.particles) {
    if (p.inv === 0) continue;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < bestDist + p.r) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

export { explode };
