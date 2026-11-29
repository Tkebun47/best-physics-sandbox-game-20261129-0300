// RUNTUH! — program penyerahan entry (Node 22, pustaka standar saja).
//
// Game-nya adalah folder game/ di samping file ini: file statis murni
// yang dimainkan langsung di browser desktop tanpa permintaan jaringan.
// Program ini menyalin game/ dan screenshots/ ke direktori output
// (/output di dalam grader, atau MAKEFUN_OUTPUT_DIR di luar grader)
// lalu menulis dossier.json — ringkasan yang dibaca juri — memakai
// buildDossier dari pustaka make.fun yang divendor di vendor/.
//
// Menjalankan secara lokal:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Memainkan gamenya secara lokal:
//   node serve.ts  (lalu buka http://localhost:8099)

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Batas yang dipakai buildDossier: teks dossier, jumlah dan ukuran
// screenshot, serta jumlah dan ukuran file game. Batas-batas ini sama
// dengan yang dipakai scorer, jadi penolakan di sini berarti penolakan
// di sana juga.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier.json tidak ditulis: ${err.message}`);
  console.error(listProblems(out));
  process.exitCode = 1;
}

// Pemeriksaan cepat yang menjelaskan penolakan buildDossier: file
// index.html hilang, screenshot kebesaran atau bukan gambar, dan
// hitungan file game.
function listProblems(root: string): string {
  const lines: string[] = [];
  const gameDir = join(root, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    lines.push('  - game/index.html tidak ada');
  }
  const shotsDir = join(root, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('  - screenshots/ tidak ada');
  } else {
    for (const name of readdirSync(shotsDir).filter((entry) => !entry.startsWith('.'))) {
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > 262144) lines.push(`  - screenshots/${name} berukuran ${size} byte (maks 262144)`);
      if (!/\.(png|jpg|jpeg)$/i.test(name)) lines.push(`  - screenshots/${name} bukan PNG atau JPEG`);
    }
  }
  return lines.length > 0 ? lines.join('\n') : '  (tidak ada penjelasan tambahan)';
}
