# 💰 WhatsApp Debt Tracker Bot

Bot WhatsApp untuk **pencatatan hutang piutang** di group chat, lengkap dengan web dashboard untuk scan QR dan panel admin. Siap deploy ke **Railway** lewat GitHub.

- Dashboard publik: `/` — status bot + QR code
- Panel admin: `/admin` — kelola command, data group, broadcast (butuh `ADMIN_TOKEN`)

---

## 🚀 Deploy ke Railway (via GitHub)

### 1. Push ke GitHub

```bash
git add -A && git commit -m "Prepare for Railway deployment" && git push
```

> Folder `session/` dan `data/` sudah masuk `.gitignore` — kredensial WhatsApp dan database **tidak** ikut ter-upload.

### 2. Buat project di Railway

1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**
2. Pilih repo ini, Railway otomatis build pakai `Dockerfile` (config-nya ada di `railway.json`)

### 3. Bikin Volume (WAJIB)

Filesystem Railway itu **ephemeral** — tanpa volume, database hutang hilang dan harus scan QR ulang setiap kali redeploy.

1. Di service → tab **Settings** → **Volumes** → **Add Volume**
2. Mount path: `/data`

### 4. Set Variables

Service → tab **Variables**:

| Variable | Value | Keterangan |
|----------|-------|------------|
| `DATA_DIR` | `/data` | Wajib, harus sama dengan mount path volume |
| `ADMIN_TOKEN` | (token rahasia bebas) | Wajib, untuk login `/admin` |
| `NODE_ENV` | `production` | Opsional, sudah di-set di Dockerfile |

`PORT` diisi otomatis oleh Railway — jangan di-set manual.

### 5. Generate domain & scan QR

1. Settings → **Networking** → **Generate Domain**
2. Buka domain-nya → scan QR code yang muncul di dashboard
3. Bot langsung jalan. Buka `/admin`, masukkan `ADMIN_TOKEN` di menu Settings

---

## 💻 Jalan di lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Tanpa `.env` pun jalan — database masuk `./data`, session masuk `./session`, token admin default `admin123`.

Mau custom? Copy `.env.example` jadi `.env`.

---

## ⚙️ Environment Variables

| Variable | Default | Fungsi |
|----------|---------|--------|
| `PORT` | `3000` | Port web server |
| `ADMIN_TOKEN` | `admin123` (dev) | Token akses panel admin. Di production wajib di-set — kalau kosong, server generate token acak dan print ke log |
| `DATA_DIR` | `./data` | Lokasi database SQLite + config JSON |
| `SESSION_DIR` | `./session` (atau `$DATA_DIR/session`) | Lokasi kredensial WhatsApp |
| `NODE_ENV` | `development` | `production` mematikan token default |

---

## 📝 Daftar Perintah

| Perintah | Fungsi |
|----------|--------|
| `!bayar [jumlah] [desc] @orang` | Catat pengeluaran (bagi rata) |
| `!bayar [desc] @orang [jumlah]` | Catat pengeluaran (nominal berbeda) |
| `!transfer [jumlah] @orang` | Bayar/lunasi hutang |
| `!lunas @orang` | Lunasi semua hutang ke orang |
| `!cek` | Lihat semua hutang |
| `!saya` | Lihat hutang pribadi |
| `!ringkas` | Cara tercepat lunasi semua |
| `!riwayat` | History transaksi |
| `!rank` | Ranking hutang |
| `!alias [nama] @orang` | Buat alias |
| `!daftar [nama]` | Daftar nama |
| `!hapus [id]` | Hapus transaksi |
| `!reset` | Reset semua data |
| `!sticker` | Buat sticker dari gambar |
| `!help` | Bantuan lengkap |

### 💡 Format Uang
- `50k` atau `50rb` = Rp 50.000
- `1.5jt` = Rp 1.500.000

---

## 📂 Struktur Project

```
wa-bot/
├── index.js               # Entry point (Express web server + shutdown handler)
├── Dockerfile             # Build image untuk Railway
├── railway.json           # Config deploy Railway (builder, healthcheck, replica)
├── .env.example           # Contoh environment variables
├── public/
│   ├── index.html         # Dashboard publik (QR + status)
│   ├── admin.html         # Panel admin
│   └── admin.js           # Logic panel admin
├── src/
│   ├── paths.js           # Resolusi DATA_DIR / SESSION_DIR
│   ├── bot.js             # Koneksi WhatsApp (Baileys)
│   ├── commandHandler.js  # Eksekusi command
│   ├── builtinCommands.js # Registry command bawaan
│   ├── customCommands.js  # Command buatan sendiri
│   ├── adminRoutes.js     # REST API admin
│   └── database.js        # SQLite
├── data/                  # Auto-generated, gitignored (database + config)
└── session/               # Auto-generated, gitignored (kredensial WA)
```

---

## ⚠️ Catatan Penting

- **Jangan pernah commit `session/`** — isinya kredensial WhatsApp, siapapun yang punya file itu bisa jadi kamu.
- **Jangan naikkan replica jadi >1.** WhatsApp hanya boleh satu koneksi per session, dan SQLite hanya boleh satu writer. `railway.json` sudah mengunci `numReplicas: 1`.
- Backup `hutang.db` secara berkala (di Railway ada di dalam volume `/data`).
- Redeploy = bot restart. Selama volume ter-mount, session tetap aman dan tidak perlu scan QR ulang.
- Kalau bot disconnect, buka dashboard untuk re-scan QR.
- Bot ini pakai library unofficial (Baileys). Ada risiko nomor kena banned kalau dipakai spam — gunakan seperlunya.
