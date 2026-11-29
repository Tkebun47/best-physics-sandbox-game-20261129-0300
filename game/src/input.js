// Masukan pemain: pemetaan pointer ke koordinat arena dan status tombol.
// Kanvas menyesuaikan jendela dengan letterbox, jadi posisi pointer
// HARUS dipetakan lewat skala dan offset kanvas yang disimpan saat
// mengatur ukuran — kalau tidak, klik tidak jatuh di tempat yang diklik.

import { ARENA } from './config.js';

// Tampilan kanvas: skala (piksel CSS per piksel logis), offset, dan
// device pixel ratio yang disimpan saat resize.
export function makeView() {
  return { scale: 1, dpr: 1, cssWidth: ARENA.width, cssHeight: ARENA.height };
}

// Mengatur ukuran tampilan kanvas agar pas di ruang yang tersedia
// sambil menjaga rasio 1280x720; mengembalikan skala yang dipakai.
export function fitCanvas(canvas, view, availWidth, availHeight) {
  const scale = Math.min(availWidth / ARENA.width, availHeight / ARENA.height);
  const cssWidth = Math.floor(ARENA.width * scale);
  const cssHeight = Math.floor(ARENA.height * scale);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.round(ARENA.width * dpr);
  canvas.height = Math.round(ARENA.height * dpr);
  view.scale = cssWidth / ARENA.width;
  view.dpr = dpr;
  view.cssWidth = cssWidth;
  view.cssHeight = cssHeight;
  return view;
}

// Mengubah posisi pointer (koordinat klien) menjadi koordinat arena.
export function toArena(canvas, view, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) / view.scale;
  const y = (clientY - rect.top) / view.scale;
  return { x, y };
}

// Status tombol keyboard: panah dan A/D untuk menggerakkan roda,
// angka 1-8 untuk ganti alat, Spasi mulai/jeda, P jeda, R ulang.
export function makeKeys() {
  const down = new Set();
  return {
    down,
    isPressed(code) {
      return down.has(code);
    },
    // Arah jalan roda: -1 kiri, +1 kanan, 0 diam.
    driveDir() {
      const left = down.has('ArrowLeft') || down.has('KeyA');
      const right = down.has('ArrowRight') || down.has('KeyD');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
  };
}

// Memasang pendengar keyboard; `onAction` dipanggil untuk tombol aksi
// sekali tekan (Spasi, P, R, angka 1-8) dengan kodenya.
export function bindKeyboard(keys, onAction) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.down.add(event.code);
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) {
      event.preventDefault();
    }
    onAction(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.down.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.down.clear();
  });
}
