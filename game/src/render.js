// Gambar dunia ke kanvas: langit, tanah dan jurang, lalu semua bagian,
// debu, dan pratinjau seretan alat. Antarmuka (bar atas, toolbar, bar
// bawah, layar judul) adalah elemen DOM, bukan gambar kanvas.

import { ARENA, COLORS, STICK_KINDS } from './config.js';
import { makeRandom, randomRange } from './random.js';

// Posisi awan dan bukit dibuat sekali dari seed supaya stabil.
const rng = makeRandom(7);
const clouds = [];
for (let i = 0; i < 6; i++) {
  clouds.push({
    x: randomRange(rng, 40, 1240),
    y: randomRange(rng, 50, 190),
    size: randomRange(rng, 50, 110),
    speed: randomRange(rng, 2, 6),
  });
}
const hills = [
  { x: 180, y: ARENA.groundY, rx: 320, ry: 130 },
  { x: 640, y: ARENA.groundY, rx: 420, ry: 170 },
  { x: 1120, y: ARENA.groundY, rx: 340, ry: 120 },
];

// Menggambar satu frame dunia. `preview` berisi garis/kotak seretan alat
// yang sedang aktif, `guideY` garis batas tinggi untuk tantangan Benteng.
export function drawWorld(ctx, world, view, preview = null, guideY = null) {
  const dpr = view.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, ARENA.width, ARENA.height);
  ctx.save();
  if (world.shake > 0.3) {
    const magnitude = world.shake * 0.6;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }
  drawSky(ctx, world.time);
  drawGround(ctx);
  if (guideY !== null) drawHeightGuide(ctx, guideY);
  drawSticks(ctx, world);
  drawBoxes(ctx, world);
  drawSingles(ctx, world);
  drawDust(ctx, world);
  if (preview) drawPreview(ctx, preview);
  ctx.restore();
}

function drawSky(ctx, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, ARENA.groundY);
  gradient.addColorStop(0, COLORS.skyTop);
  gradient.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ARENA.width, ARENA.groundY + 2);

  // Matahari.
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath();
  ctx.arc(1105, 92, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath();
  ctx.arc(1105, 92, 62, 0, Math.PI * 2);
  ctx.fill();

  // Awan bergerak pelan.
  ctx.fillStyle = COLORS.cloud;
  for (const cloud of clouds) {
    const x = (((cloud.x + time * cloud.speed) % 1400) + 1400) % 1400 - 70;
    ctx.beginPath();
    ctx.ellipse(x, cloud.y, cloud.size, cloud.size * 0.36, 0, 0, Math.PI * 2);
    ctx.ellipse(x - cloud.size * 0.5, cloud.y + 8, cloud.size * 0.55, cloud.size * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(x + cloud.size * 0.5, cloud.y + 8, cloud.size * 0.55, cloud.size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bukit di kejauhan.
  ctx.fillStyle = COLORS.hillFar;
  for (const hill of hills) {
    ctx.beginPath();
    ctx.ellipse(hill.x, hill.y + 30, hill.rx, hill.ry, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.hillNear;
  ctx.beginPath();
  ctx.ellipse(420, ARENA.groundY + 40, 500, 90, 0, Math.PI, 0);
  ctx.fill();
}

function drawGround(ctx) {
  const g = ARENA.groundY;
  const px = ARENA.pitX;
  const pr = ARENA.pitRightX;
  const pf = ARENA.pitFloorY;

  // Badan tanah.
  ctx.fillStyle = COLORS.soil;
  ctx.fillRect(0, g, px, ARENA.height - g);
  ctx.fillRect(pr, g, ARENA.width - pr, ARENA.height - g);
  // Dinding dan lantai jurang.
  ctx.fillStyle = COLORS.pitWall;
  ctx.fillRect(px, g, pr - px, pf - g);
  ctx.fillStyle = COLORS.pitFloor;
  ctx.fillRect(px, pf, pr - px, ARENA.height - pf);
  // Lapisan tanah lebih gelap di bawah permukaan.
  ctx.fillStyle = COLORS.soilDark;
  ctx.fillRect(0, g + 26, px, 10);
  ctx.fillRect(pr, g + 26, ARENA.width - pr, 10);
  // Rumput di permukaan tanah.
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, g, px, 9);
  ctx.fillRect(pr, g, ARENA.width - pr, 9);
  ctx.fillRect(px, pf, pr - px, 7);
  // Dua penanda kuning kecil di bibir jurang.
  ctx.fillStyle = COLORS.pitMarker;
  ctx.fillRect(px - 14, g - 12, 12, 12);
  ctx.fillRect(pr + 2, g - 12, 12, 12);
}

// Garis batas tinggi 300 piksel untuk tantangan Benteng Tahan.
function drawHeightGuide(ctx, guideY) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(60, guideY);
  ctx.lineTo(ARENA.width - 60, guideY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = COLORS.pitMarker;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('BATAS 300 px — bangun menara sampai garis ini', 70, guideY - 10);
  ctx.restore();
}

// Tongkat: balok kayu/baja, tali, dan as roda. Sisi kotak digambar
// sebagai kotak utuh di drawBoxes, bukan di sini.
function drawSticks(ctx, world) {
  for (const stick of world.sticks) {
    if (!stick.alive) continue;
    if (stick.kind === 'rigid') continue;
    const thickness = STICK_KINDS[stick.kind]?.thickness ?? 2;
    ctx.strokeStyle = stickColor(stick);
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    if (stick.kind === 'rope') {
      ctx.setLineDash([6, 4]);
    }
    ctx.beginPath();
    ctx.moveTo(stick.a.x, stick.a.y);
    ctx.lineTo(stick.b.x, stick.b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Baut di ujung balok kayu/baja.
    if (stick.kind === 'wood' || stick.kind === 'steel') {
      ctx.fillStyle = stick.kind === 'steel' ? COLORS.steelDark : COLORS.woodDark;
      ctx.beginPath();
      ctx.arc(stick.a.x, stick.a.y, 3, 0, Math.PI * 2);
      ctx.arc(stick.b.x, stick.b.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function stickColor(stick) {
  if (stick.kind === 'rope') return COLORS.rope;
  if (stick.kind === 'axle') return '#3a3f44';
  if (stick.kind === 'steel') return COLORS.steel;
  return COLORS.wood;
}

// Kotak digambar sebagai segi empat berisi dari posisi sudutnya,
// lengkap dengan garis silang.
function drawBoxes(ctx, world) {
  const boxes = new Map();
  for (const part of world.parts) {
    if (part.kind === 'box') boxes.set(part.id, part);
  }
  if (boxes.size === 0) return;
  const cornersByPart = new Map();
  for (const p of world.particles) {
    for (const partId of p.parts) {
      if (!boxes.has(partId)) continue;
      if (!cornersByPart.has(partId)) cornersByPart.set(partId, []);
      cornersByPart.get(partId).push(p);
    }
  }
  for (const [partId, corners] of cornersByPart) {
    if (corners.length !== 4) continue;
    const part = boxes.get(partId);
    // Urutkan sudut mengelilingi titik tengah supaya segi empat benar.
    const cx = corners.reduce((sum, p) => sum + p.x, 0) / 4;
    const cy = corners.reduce((sum, p) => sum + p.y, 0) / 4;
    const ordered = [...corners].sort((a, b) => {
      return Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx);
    });
    ctx.fillStyle = part.color;
    ctx.strokeStyle = shadeOf(part.color);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ordered[0].x, ordered[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(ordered[i].x, ordered[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Garis silang di dalam kotak.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ordered[0].x, ordered[0].y);
    ctx.lineTo(ordered[2].x, ordered[2].y);
    ctx.moveTo(ordered[1].x, ordered[1].y);
    ctx.lineTo(ordered[3].x, ordered[3].y);
    ctx.stroke();
  }
}

function shadeOf(color) {
  if (color === COLORS.redBox) return COLORS.redBoxDark;
  if (color === COLORS.wood) return COLORS.woodDark;
  return 'rgba(0, 0, 0, 0.35)';
}

// Roda, bola, dan jangkar tali digambar per partikel.
function drawSingles(ctx, world) {
  for (const p of world.particles) {
    const partColor = partColorOf(world, p);
    if (p.wheel) {
      drawWheel(ctx, p);
      continue;
    }
    // Sudut kotak dan ujung balok sudah digambar bersama bagiannya.
    if (isBoxCorner(world, p) || isBeamEnd(world, p)) continue;
    // Jangkar tali: titik kecil.
    if (p.inv === 0) {
      ctx.fillStyle = '#2c2c2c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = partColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Kilau kecil di bola.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function partColorOf(world, p) {
  for (const partId of p.parts) {
    const part = world.parts.find((entry) => entry.id === partId);
    if (part) return part.color;
  }
  return COLORS.wood;
}

function isBoxCorner(world, p) {
  for (const partId of p.parts) {
    const part = world.parts.find((entry) => entry.id === partId);
    if (part && part.kind === 'box') return true;
  }
  return false;
}

function isBeamEnd(world, p) {
  for (const partId of p.parts) {
    const part = world.parts.find((entry) => entry.id === partId);
    if (part && part.kind === 'beam') return true;
  }
  return false;
}

function drawWheel(ctx, wheel) {
  ctx.fillStyle = COLORS.wheel;
  ctx.beginPath();
  ctx.arc(wheel.x, wheel.y, wheel.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#33383d';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Jari-jari berputar mengikuti spin roda.
  ctx.strokeStyle = COLORS.wheelHub;
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const angle = wheel.spin + (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(wheel.x, wheel.y);
    ctx.lineTo(wheel.x + Math.cos(angle) * (wheel.r - 3), wheel.y + Math.sin(angle) * (wheel.r - 3));
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.wheelHub;
  ctx.beginPath();
  ctx.arc(wheel.x, wheel.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawDust(ctx, world) {
  ctx.fillStyle = COLORS.dust;
  for (const mote of world.dust) {
    const alpha = Math.max(0, 1 - mote.age / mote.life);
    ctx.globalAlpha = alpha * 0.8;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPreview(ctx, preview) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  if (preview.type === 'beam') {
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
  } else if (preview.type === 'box') {
    const x = Math.min(preview.x1, preview.x2);
    const y = Math.min(preview.y1, preview.y2);
    const w = Math.abs(preview.x2 - preview.x1);
    const h = Math.abs(preview.y2 - preview.y1);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}
