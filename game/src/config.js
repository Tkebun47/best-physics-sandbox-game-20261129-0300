// RUNTUH! — Sandbox Fisika
// Pengaturan dunia, material, alat, dan tantangan. Semua angka di sini
// adalah satu-satunya sumber kebenaran untuk ukuran arena dan perilaku
// bahan; modul lain hanya membaca dari file ini.

// Arena logis tempat semua simulasi berjalan (piksel).
export const ARENA = {
  width: 1280,
  height: 720,
  groundY: 664,
  pitX: 520,
  pitWidth: 260,
  pitDepth: 50,
  get pitFloorY() {
    return this.groundY + this.pitDepth;
  },
  get pitRightX() {
    return this.pitX + this.pitWidth;
  },
};

// Konstanta mesin fisika verlet.
export const ENGINE = {
  gravity: 1400, // piksel per detik kuadrat
  step: 1 / 60, // langkah tetap
  solverPasses: 4, // iterasi penyelesaian tongkat per langkah
  airDrag: 0.999, // hambatan udara per langkah
  maxParticles: 420,
  drivePush: 0.8, // dorongan roda per langkah
  snapRadius: 26, // radius tempel ujung balok ke partikel bebas
  explodeRadius: 150,
  explodePower: 15,
};

// Sifat tiap bahan: seberapa berat, seberapa memantul, seberapa licin,
// dan seberapa jauh tongkatnya boleh meregang sebelum putus.
export const MATERIALS = {
  wood: { density: 1.0, restitution: 0.05, friction: 0.9, breakStrain: 0.14 },
  steel: { density: 2.2, restitution: 0.15, friction: 0.55, breakStrain: 0.32 },
  rope: { density: 0.2, restitution: 0.0, friction: 0.0, breakStrain: Infinity },
  rubber: { density: 0.8, restitution: 0.75, friction: 0.85, breakStrain: Infinity },
};

// Jenis tongkat. "axle" (as roda) dan "rigid" (rangka kotak) tidak
// pernah putus, begitu juga tali.
export const STICK_KINDS = {
  wood: { thickness: 5 },
  steel: { thickness: 3 },
  rope: { thickness: 2 },
  axle: { thickness: 3 },
  rigid: { thickness: 2 },
};

// Delapan alat di toolbar kiri, urut sesuai tombol angka 1-8.
export const TOOLS = [
  { id: 'beam', key: '1', label: 'Balok', hint: 'Seret untuk menarik balok kayu.' },
  { id: 'box', key: '2', label: 'Kotak', hint: 'Klik atau seret untuk menaruh kotak.' },
  { id: 'wheel', key: '3', label: 'Roda', hint: 'Klik untuk menaruh roda; dekat sambungan, roda tersambung as.' },
  { id: 'ball', key: '4', label: 'Bola', hint: 'Klik untuk menaruh bola karet yang memantul.' },
  { id: 'steelball', key: '5', label: 'Bola Besi', hint: 'Klik untuk menaruh bola baja berat.' },
  { id: 'blast', key: '6', label: 'Ledakan', hint: 'Klik untuk meledakkan titik itu.' },
  { id: 'grab', key: '7', label: 'Pegang', hint: 'Seret partikel, lepas untuk melempar.' },
  { id: 'erase', key: '8', label: 'Hapus', hint: 'Klik bagian untuk menghilangkannya.' },
];

// Empat tantangan di bar atas.
export const CHALLENGES = [
  { id: 'free', label: 'Pasir Bebas' },
  { id: 'tower', label: 'Runtuhkan Menara' },
  { id: 'bridge', label: 'Jembatan' },
  { id: 'fort', label: 'Benteng Tahan' },
];

// Palet warna dunia dan bagian-bagiannya.
export const COLORS = {
  skyTop: '#16263f',
  skyBottom: '#3d6a96',
  sun: '#ffd94d',
  cloud: 'rgba(255,255,255,0.75)',
  hillFar: '#2c4a2e',
  hillNear: '#24401f',
  soil: '#7a5230',
  soilDark: '#5d3d22',
  grass: '#4d8a3a',
  pitWall: '#4a2f1a',
  pitFloor: '#3a2412',
  pitMarker: '#ffd94d',
  wood: '#a9713d',
  woodDark: '#7d5027',
  steel: '#9aa4ad',
  steelDark: '#6e7880',
  redBox: '#c0392b',
  redBoxDark: '#8e2a20',
  gold: '#f2c230',
  goldDark: '#b8931f',
  rubber: '#d64541',
  wheel: '#5b6066',
  wheelHub: '#c8cdd2',
  rope: '#d8c9a3',
  dust: '#cbb693',
};
