# RUNTUH! — Sandbox Fisika

[![make.fun](https://make.fun/badge.svg)](https://make.fun)
[![Built with make.fun](https://make.fun/badge-built.svg)](https://make.fun)
[![Referral](https://make.fun/r/85mwn9zn)](https://make.fun/r/85mwn9zn)

Game sandbox fisika 2D yang berjalan offline di browser desktop dari file statis. Bangun struktur dari balok kayu, kotak, dan roda, jatuhkan bola karet dan bola besi, ledakkan, lalu saksikan semuanya runtuh — dengan mesin fisika verlet yang ditulis dari nol dalam JavaScript vanilla (gravitasi, tabrakan, tongkat yang bisa putus, roda yang bisa dikendarai).

## Main

- **Alat (toolbar kiri, tombol 1–8):** Balok (seret), Kotak (klik/seret), Roda (klik), Bola (klik), Bola Besi (klik), Ledakan (klik), Pegang (seret lalu lepas untuk melempar), Hapus (klik).
- **Kendaraan:** tombol panah atau A / D menggerakkan semua roda yang bertumpu di tanah.
- **Tantangan:** Pasir Bebas (main bebas), Runtuhkan Menara (jatuhkan menara merah dengan 3 bola perusak), Jembatan (bangun jembatan di atas jurang, tekan Uji untuk menggelindingkan bola emas), Benteng Tahan (bangun menara 300 piksel yang tahan hantaman bola perusak).
- **Tombol:** Spasi mulai / jeda, P jeda, R ulang tantangan.

## Jalan lokal

```sh
node serve.ts
# buka http://localhost:8099
```

## Serahkan

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` menyalin `game/` dan `screenshots/` ke direktori output dan menulis `dossier.json` memakai pustaka make.fun yang divendor.

## Lisensi

MIT — lihat [LICENSE](LICENSE).
