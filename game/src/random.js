// Angka acak berbibit (seeded) supaya adegan dan screenshot bisa
// diulang persis sama dari satu seed. Mesinnya mulberry32, kecil dan
// cukup untuk kebutuhan visual game ini.

// Membuat generator acak dari sebuah seed bilangan bulat.
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// Angka acak di antara min (inklusif) dan max (eksklusif).
export function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

// Memilih satu anggota array secara acak.
export function randomPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
