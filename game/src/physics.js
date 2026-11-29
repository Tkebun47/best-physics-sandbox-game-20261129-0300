// Mesin fisika verlet untuk RUNTUH!
// Partikel menyimpan posisi sekarang dan posisi sebelumnya; kecepatan
// adalah selisih keduanya. Tongkat menjaga jarak antar partikel.
// Tabrakan hanya mengoreksi posisi di tiap iterasi solver, sedangkan
// pantulan dan gesekan (respons kecepatan) hanya diterapkan sekali per
// partikel per langkah, dan hanya saat benar-benar membentur — kontak
// diam tidak boleh mengubah kecepatan, kalau tidak roda jadi lengket
// dan mobil tidak bisa menanjak.

import { ARENA, ENGINE, MATERIALS, STICK_KINDS } from './config.js';

// Membuat dunia kosong lengkap dengan segmen statis: tanah kiri dan
// kanan, dinding dan lantai jurang, serta dinding kiri-kanan arena.
export function makeWorld() {
  const g = ARENA.groundY;
  const px = ARENA.pitX;
  const pr = ARENA.pitRightX;
  const pf = ARENA.pitFloorY;
  const world = {
    particles: [],
    sticks: [],
    parts: [],
    dust: [],
    shake: 0,
    time: 0,
    nextParticleId: 1,
    nextPartId: 1,
    brokenSticks: 0,
    statics: [
      { x1: 0, y1: g, x2: px, y2: g },
      { x1: px, y1: g, x2: px, y2: pf },
      { x1: px, y1: pf, x2: pr, y2: pf },
      { x1: pr, y1: pf, x2: pr, y2: g },
      { x1: pr, y1: g, x2: ARENA.width, y2: g },
      { x1: 0, y1: 0, x2: 0, y2: ARENA.height },
      { x1: ARENA.width, y1: 0, x2: ARENA.width, y2: ARENA.height },
    ],
  };
  return world;
}

// Massa dari luas penampang dan bahan; inversnya dipakai sebagai bobot
// saat tongkat dan tabrakan mendorong partikel.
export function massFor(material, area) {
  const density = MATERIALS[material].density;
  const mass = Math.max(0.5, (density * area) / 60);
  return 1 / mass;
}

// Menambah satu partikel ke dunia. `opts` boleh berisi radius, bahan,
// massa (sebagai invers), pin (partikel tetap), roda, dan id bagian.
export function addParticle(world, x, y, opts = {}) {
  if (world.particles.length >= ENGINE.maxParticles) return null;
  const particle = {
    id: world.nextParticleId++,
    x,
    y,
    ox: x,
    oy: y,
    r: opts.radius ?? 6,
    mat: opts.material ?? 'wood',
    inv: opts.pinned ? 0 : (opts.invMass ?? 0.1),
    wheel: !!opts.wheel,
    spin: 0,
    parts: new Set(),
  };
  if (opts.partId !== undefined) particle.parts.add(opts.partId);
  if (opts.vx !== undefined || opts.vy !== undefined) {
    const vx = opts.vx ?? 0;
    const vy = opts.vy ?? 0;
    particle.ox = x - vx * ENGINE.step;
    particle.oy = y - vy * ENGINE.step;
  }
  world.particles.push(particle);
  return particle;
}

// Menambah satu tongkat antara dua partikel.
export function addStick(world, a, b, kind, material, partId) {
  const stick = {
    a,
    b,
    rest: Math.hypot(b.x - a.x, b.y - a.y),
    kind,
    mat: material,
    part: partId,
    alive: true,
  };
  world.sticks.push(stick);
  return stick;
}

// Mendaftarkan satu bagian (part): kumpulan partikel dan tongkat yang
// dihapus bersamaan oleh alat Hapus.
export function addPart(world, kind, color) {
  const part = { id: world.nextPartId++, kind, color, label: kind };
  world.parts.push(part);
  return part;
}

// Menghapus satu bagian: tongkatnya dicabut, partikel yang tidak lagi
// dimiliki bagian mana pun ikut hilang.
export function removePart(world, partId) {
  world.sticks = world.sticks.filter((stick) => stick.part !== partId);
  for (const particle of world.particles) {
    particle.parts.delete(partId);
  }
  const gone = new Set();
  world.particles = world.particles.filter((particle) => {
    if (particle.parts.size > 0) return true;
    gone.add(particle.id);
    return false;
  });
  // Tongkat bagian lain yang menempel ke partikel yang hilang (misalnya
  // as roda ke sudut sasis yang dihapus) ikut dicabut supaya tidak ada
  // tongkat yang menggantung ke titik hantu.
  if (gone.size > 0) {
    world.sticks = world.sticks.filter((stick) => !gone.has(stick.a.id) && !gone.has(stick.b.id));
  }
  world.parts = world.parts.filter((part) => part.id !== partId);
}

// Titik terdekat pada sebuah segmen dari posisi (x, y).
function closestOnSegment(x, y, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((x - seg.x1) * dx + (y - seg.y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: seg.x1 + dx * t, y: seg.y1 + dy * t };
}

function closestOnStick(x, y, stick) {
  return closestOnSegment(x, y, { x1: stick.a.x, y1: stick.a.y, x2: stick.b.x, y2: stick.b.y });
}

// Satu langkah simulasi: integrasi, dorongan roda, solver, lalu
// pemutusan tongkat yang terlalu meregang.
export function stepWorld(world, driveDir) {
  const dt = ENGINE.step;
  const gravityStep = ENGINE.gravity * dt * dt;

  for (const p of world.particles) {
    if (p.inv === 0) continue;
    const vx = (p.x - p.ox) * ENGINE.airDrag;
    const vy = (p.y - p.oy) * ENGINE.airDrag;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx;
    p.y += vy + gravityStep;
  }
  // Posisi awal langkah (setelah integrasi, sebelum solver) dipakai
  // untuk mendeteksi partikel yang menyeberangi garis statis selama
  // langkah ini.
  for (const p of world.particles) {
    p.sx = p.x;
    p.sy = p.y;
  }

  if (driveDir !== 0) driveWheels(world, driveDir);

  // Respons kecepatan hanya di iterasi pertama, dijaga satu kali per
  // partikel lewat set `responded`. Sebelum solver, tangkap dulu
  // partikel yang bergerak begitu cepat sampai melompati segmen statis
  // dalam satu langkah (tunneling).
  const responded = new Set();
  const restDamped = new Set();
  sweptStatics(world, responded);
  for (let pass = 0; pass < ENGINE.solverPasses; pass++) {
    satisfySticks(world);
    collideWithStatics(world, pass === 0 ? responded : null, pass === 0 ? restDamped : null);
    collideParticles(world, pass === 0 ? responded : null);
    collideWithSticks(world, pass === 0 ? responded : null, pass === 0 ? restDamped : null);
  }
  // Sapuan akhir: kalau tongkat mendorong partikel menembus garis
  // statis di iterasi terakhir, kembalikan ke sisi yang benar.
  collideWithStatics(world, null, null);

  breakSticks(world);
  world.time += dt;
  updateDust(world);
  if (world.shake > 0.2) world.shake *= 0.88;
  else world.shake = 0;
}

// Menjaga panjang tiap tongkat yang masih hidup.
function satisfySticks(world) {
  for (const stick of world.sticks) {
    if (!stick.alive) continue;
    const a = stick.a;
    const b = stick.b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) continue;
    const weight = a.inv + b.inv;
    if (weight === 0) continue;
    const correction = (dist - stick.rest) / dist;
    const fa = a.inv / weight;
    const fb = b.inv / weight;
    a.x += dx * correction * fa;
    a.y += dy * correction * fa;
    b.x -= dx * correction * fb;
    b.y -= dy * correction * fb;
  }
}

// Respons kecepatan benturan yang dipakai bersama: pantulan sepanjang
// normal plus gesekan sepanjang tangen, sekali per partikel per langkah.
function applyImpact(world, p, nx, ny, responded) {
  if (responded.has(p.id)) return;
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  if (vn >= -0.5) return;
  responded.add(p.id);
  const mat = MATERIALS[p.mat];
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const vnAfter = -vn * mat.restitution;
  const vtAfter = vt * (1 - 0.25 * mat.friction);
  const nvx = nx * vnAfter + tx * vtAfter;
  const nvy = ny * vnAfter + ty * vtAfter;
  p.ox = p.x - nvx;
  p.oy = p.y - nvy;
  if (p.wheel) p.spin += (vt / p.r) * 0.6;
  if (vn < -6) spawnDust(world, p.x, p.y, Math.min(6, Math.round(-vn * 0.4)));
}

// Menangkap partikel yang dalam satu langkah melompati garis segmen
// statis (tunneling): garis gerak dari posisi sebelumnya ke posisi
// sekarang memotong segmen. Partikel dikembalikan ke sisi asalnya.
function sweptStatics(world, responded) {
  for (const p of world.particles) {
    if (p.inv === 0) continue;
    for (const seg of world.statics) {
      if (seg.y1 === seg.y2) {
        const d0 = p.oy - seg.y1;
        const d1 = p.y - seg.y1;
        if (d0 === 0 || d0 * d1 >= 0) continue;
        const t = d0 / (d0 - d1);
        const xc = p.ox + (p.x - p.ox) * t;
        const lo = Math.min(seg.x1, seg.x2) - p.r;
        const hi = Math.max(seg.x1, seg.x2) + p.r;
        if (xc < lo || xc > hi) continue;
        const ny = d1 > 0 ? -1 : 1;
        p.y = seg.y1 + ny * p.r;
        applyImpact(world, p, 0, ny, responded);
      } else if (seg.x1 === seg.x2) {
        const d0 = p.ox - seg.x1;
        const d1 = p.x - seg.x1;
        if (d0 === 0 || d0 * d1 >= 0) continue;
        const t = d0 / (d0 - d1);
        const yc = p.oy + (p.y - p.oy) * t;
        const lo = Math.min(seg.y1, seg.y2) - p.r;
        const hi = Math.max(seg.y1, seg.y2) + p.r;
        if (yc < lo || yc > hi) continue;
        const nx = d1 > 0 ? -1 : 1;
        p.x = seg.x1 + nx * p.r;
        applyImpact(world, p, nx, 0, responded);
      }
    }
  }
}

// Normal yang mengembalikan partikel ke sisi asalnya kalau ia
// menyeberangi garis segmen selama langkah ini (posisi awal langkah
// di satu sisi garis, posisi sekarang di sisi lain, dan titik
// penyeberangannya berada di dalam rentang segmen).
function crossingNormal(p, seg) {
  if (seg.y1 === seg.y2) {
    const s0 = p.sy - seg.y1;
    const s1 = p.y - seg.y1;
    if (s0 === 0 || s0 * s1 >= 0) return null;
    const t = s0 / (s0 - s1);
    const xc = p.sx + (p.x - p.sx) * t;
    if (xc < Math.min(seg.x1, seg.x2) || xc > Math.max(seg.x1, seg.x2)) return null;
    return { x: 0, y: s0 < 0 ? -1 : 1 };
  }
  const s0 = p.sx - seg.x1;
  const s1 = p.x - seg.x1;
  if (s0 === 0 || s0 * s1 >= 0) return null;
  const t = s0 / (s0 - s1);
  const yc = p.sy + (p.y - p.sy) * t;
  if (yc < Math.min(seg.y1, seg.y2) || yc > Math.max(seg.y1, seg.y2)) return null;
  return { x: s0 < 0 ? -1 : 1, y: 0 };
}

// Gesekan diam sekali per langkah untuk partikel bukan roda: meredam
// kecepatan tangensial supaya tumpukan tidak merayap, tanpa menyentuh
// kecepatan normal dan tanpa menghalangi roda yang dikendarai.
function dampTangential(p, nx, ny, factor, restDamped) {
  if (!restDamped || p.wheel || restDamped.has(p.id)) return;
  restDamped.add(p.id);
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const vtAfter = vt * factor;
  p.ox = p.x - (nx * vn + tx * vtAfter);
  p.oy = p.y - (ny * vn + ty * vtAfter);
}

// Partikel melawan segmen statis (tanah, dinding jurang).
function collideWithStatics(world, responded, restDamped) {
  for (const p of world.particles) {
    if (p.inv === 0) continue;
    for (const seg of world.statics) {
      const near = closestOnSegment(p.x, p.y, seg);
      const cross = crossingNormal(p, seg);
      if (cross) {
        // Sudah menyeberang garis: kembalikan ke sisi asal, sejauh
        // jari-jari dari garis, supaya tidak tenggelam ke bawah tanah.
        const dist = Math.hypot(p.x - near.x, p.y - near.y);
        p.x += cross.x * (p.r + dist);
        p.y += cross.y * (p.r + dist);
        if (responded) applyImpact(world, p, cross.x, cross.y, responded);
        continue;
      }
      let nx = p.x - near.x;
      let ny = p.y - near.y;
      const dist = Math.hypot(nx, ny);
      if (dist >= p.r) continue;
      if (dist > 0.0001) {
        nx /= dist;
        ny /= dist;
      } else {
        nx = 0;
        ny = -1;
      }
      const push = p.r - dist;
      p.x += nx * push;
      p.y += ny * push;
      if (responded) {
        applyImpact(world, p, nx, ny, responded);
        if (!responded.has(p.id)) {
          dampTangential(p, nx, ny, 0.92, restDamped);
        }
      }
    }
  }
}

// Partikel saling dorong saat bersentuhan.
function collideParticles(world, responded) {
  const list = world.particles;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (a.inv === 0 && b.inv === 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.r + b.r;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq < 0.000001) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      const weight = a.inv + b.inv;
      if (weight === 0) continue;
      const fa = a.inv / weight;
      const fb = b.inv / weight;
      a.x -= nx * overlap * fa;
      a.y -= ny * overlap * fa;
      b.x += nx * overlap * fb;
      b.y += ny * overlap * fb;
      if (responded) {
        const rvx = (b.x - b.ox) - (a.x - a.ox);
        const rvy = (b.y - b.oy) - (a.y - a.oy);
        const rvn = rvx * nx + rvy * ny;
        if (rvn < -0.5) {
          const restitution = (MATERIALS[a.mat].restitution + MATERIALS[b.mat].restitution) / 2;
          const impulse = (-(1 + restitution) * rvn) / weight;
          if (!responded.has(a.id)) {
            responded.add(a.id);
            a.ox += nx * impulse * a.inv;
            a.oy += ny * impulse * a.inv;
          }
          if (!responded.has(b.id)) {
            responded.add(b.id);
            b.ox -= nx * impulse * b.inv;
            b.oy -= ny * impulse * b.inv;
          }
          if (a.wheel) a.spin += ((rvx * -ny + rvy * nx) / a.r) * 0.3;
          if (b.wheel) b.spin += ((rvx * -ny + rvy * nx) / b.r) * 0.3;
        }
      }
    }
  }
}

// Tanda orientasi tiga titik (untuk uji perpotongan dua segmen).
function orient(ax, ay, bx, by, cx, cy) {
  const value = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (value > 0.0001) return 1;
  if (value < -0.0001) return -1;
  return 0;
}

// Normal yang mengembalikan partikel ke sisi asalnya kalau garis
// geraknya selama langkah ini memotong tongkat (tunneling): garis dari
// posisi awal langkah ke posisi sekarang bersilangan dengan tongkat.
function stickCrossing(p, stick) {
  const ax = stick.a.x;
  const ay = stick.a.y;
  const bx = stick.b.x;
  const by = stick.b.y;
  const o1 = orient(ax, ay, bx, by, p.sx, p.sy);
  const o2 = orient(ax, ay, bx, by, p.x, p.y);
  const o3 = orient(p.sx, p.sy, p.x, p.y, ax, ay);
  const o4 = orient(p.sx, p.sy, p.x, p.y, bx, by);
  if (o1 === 0 || o2 === 0 || o3 === 0 || o4 === 0) return null;
  if (o1 * o2 >= 0 || o3 * o4 >= 0) return null;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  let nx = -(by - ay);
  let ny = bx - ax;
  const len = Math.hypot(nx, ny);
  if (len < 0.0001) return null;
  nx /= len;
  ny /= len;
  if ((p.sx - mx) * nx + (p.sy - my) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

// Menjawab tabrakan partikel-tongkat dua arah: partikel didorong keluar
// sepanjang normal, dan ujung tongkat didorong ke arah berlawanan
// sebanding bobotnya. Satu arah saja tidak cukup: sasis yang jatuh ke
// atas roda akan menekan roda ke tanah tanpa pernah terangkat sendiri,
// lalu roda terlontar.
function pushStickContact(world, p, stick, nx, ny, amount, responded) {
  const dx = stick.b.x - stick.a.x;
  const dy = stick.b.y - stick.a.y;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((p.x - stick.a.x) * dx + (p.y - stick.a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const invContact = (1 - t) * stick.a.inv + t * stick.b.inv;
  const total = p.inv + invContact;
  if (total === 0) return;
  const pushP = amount * (p.inv / total);
  const pushS = amount * (invContact / total);
  p.x += nx * pushP;
  p.y += ny * pushP;
  stick.a.x -= nx * pushS * (1 - t);
  stick.a.y -= ny * pushS * (1 - t);
  stick.b.x -= nx * pushS * t;
  stick.b.y -= ny * pushS * t;
  if (responded) {
    applyImpact(world, p, nx, ny, responded);
  }
}

// Partikel melawan tongkat (tongkat berlaku seperti batang tipis).
function collideWithSticks(world, responded, restDamped) {
  for (const p of world.particles) {
    if (p.inv === 0) continue;
    for (const stick of world.sticks) {
      if (!stick.alive) continue;
      if (stick.a === p || stick.b === p) continue;
      const near = closestOnStick(p.x, p.y, stick);
      const half = (STICK_KINDS[stick.kind]?.thickness ?? 2) / 2;
      const reach = p.r + half;
      const cross = stickCrossing(p, stick);
      if (cross) {
        // Sudah menembus tongkat: kembalikan ke sisi asal.
        const dist = Math.hypot(p.x - near.x, p.y - near.y);
        pushStickContact(world, p, stick, cross.x, cross.y, reach + dist, responded);
        continue;
      }
      let nx = p.x - near.x;
      let ny = p.y - near.y;
      const dist = Math.hypot(nx, ny);
      if (dist >= reach) continue;
      if (dist > 0.0001) {
        nx /= dist;
        ny /= dist;
      } else {
        nx = 0;
        ny = -1;
      }
      const push = reach - dist;
      pushStickContact(world, p, stick, nx, ny, push, responded);
      if (responded && !responded.has(p.id)) {
        dampTangential(p, nx, ny, 0.92, restDamped);
      }
    }
  }
}

// Tongkat putus kalau regangannya melewati batas bahannya. As roda,
// rangka kotak, dan tali tidak pernah putus.
function breakSticks(world) {
  for (const stick of world.sticks) {
    if (!stick.alive) continue;
    if (stick.kind === 'axle' || stick.kind === 'rigid' || stick.kind === 'rope') continue;
    const mat = MATERIALS[stick.mat];
    if (!isFinite(mat.breakStrain)) continue;
    const dist = Math.hypot(stick.b.x - stick.a.x, stick.b.y - stick.a.y);
    const strain = Math.abs(dist - stick.rest) / stick.rest;
    if (strain > mat.breakStrain) {
      stick.alive = false;
      world.brokenSticks++;
      spawnDust(world, (stick.a.x + stick.b.x) / 2, (stick.a.y + stick.b.y) / 2, 5);
    }
  }
}

// Roda hanya didorong kalau bertumpu pada sesuatu di bawahnya.
// Jarak vertikal diukur sebagai y permukaan dikurangi y roda: positif
// berarti permukaan ada DI BAWAH roda.
function wheelIsSupported(world, wheel) {
  for (const seg of world.statics) {
    const near = closestOnSegment(wheel.x, wheel.y, seg);
    const dist = Math.hypot(wheel.x - near.x, wheel.y - near.y);
    const gapBelow = near.y - wheel.y;
    if (dist <= wheel.r + 4 && gapBelow > -2) return true;
  }
  for (const other of world.particles) {
    if (other === wheel) continue;
    const dx = other.x - wheel.x;
    const dy = other.y - wheel.y;
    const dist = Math.hypot(dx, dy);
    if (dist < wheel.r + other.r + 3 && dy > 0) return true;
  }
  for (const stick of world.sticks) {
    if (!stick.alive) continue;
    if (stick.a === wheel || stick.b === wheel) continue;
    const near = closestOnStick(wheel.x, wheel.y, stick);
    const dist = Math.hypot(wheel.x - near.x, wheel.y - near.y);
    const gapBelow = near.y - wheel.y;
    if (dist <= wheel.r + 4 && gapBelow > -2) return true;
  }
  return false;
}

// Dorongan roda: menggeser posisi sebelumnya supaya kecepatan bertambah
// ke arah jalan, plus memutar roda.
function driveWheels(world, dir) {
  for (const p of world.particles) {
    if (!p.wheel || p.inv === 0) continue;
    if (!wheelIsSupported(world, p)) continue;
    p.ox -= dir * ENGINE.drivePush;
    p.spin += (dir * ENGINE.drivePush) / p.r;
  }
}

// Ledakan: impuls radial ke partikel di sekitar titik, plus debu dan
// getar layar.
export function explode(world, x, y) {
  const radius = ENGINE.explodeRadius;
  for (const p of world.particles) {
    if (p.inv === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist >= radius || dist < 0.001) continue;
    const force = (1 - dist / radius) * ENGINE.explodePower;
    p.ox -= (dx / dist) * force;
    p.oy -= (dy / dist) * force;
  }
  world.shake = 14;
  spawnDust(world, x, y, 18);
}

// Partikel debu kecil untuk benturan keras dan ledakan.
export function spawnDust(world, x, y, count) {
  for (let i = 0; i < count; i++) {
    if (world.dust.length > 220) return;
    const angle = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * 70;
    world.dust.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.5 + Math.random() * 0.4,
      age: 0,
      size: 2 + Math.random() * 3,
    });
  }
}

function updateDust(world) {
  const dt = ENGINE.step;
  for (const mote of world.dust) {
    mote.age += dt;
    mote.x += mote.vx * dt;
    mote.y += mote.vy * dt;
    mote.vy += 300 * dt;
  }
  world.dust = world.dust.filter((mote) => mote.age < mote.life);
}
