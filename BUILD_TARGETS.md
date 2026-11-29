# ArtaStudio Multiplatform Build & Distribution Guide

Dokumen ini menyediakan spesifikasi teknis dan panduan operasional langkah demi langkah untuk membangun (*compile/bundle*) dan mendistribusikan **ArtaStudio** ke seluruh target platform yang didukung:
1. **PWA (Progressive Web App)** — Desktop & Mobile Web
2. **Linux .AppImage** — Paket binary mandiri (*self-contained*)
3. **Windows .exe** — NSIS Installer & Portable Executable
4. **Android .apk** — Hybrid Capacitor + PRoot Debian Runtime

---

## 1. Arsitektur Multiplatform ArtaStudio

ArtaStudio dirancang dengan arsitektur **Hybrid Client-Daemon**:
* **Frontend Web UI (`client/`)**: Aplikasi single-page React 18 + Tailwind CSS + Vite dengan dukungan terminal berbasis xterm.js dan Service Worker offline PWA.
* **Backend Daemon Server (`server/` & `bin/artastudio.js`)**: Server Node.js Express + WebSocket yang mengorkestrasikan AI autonomous agents, PTY terminals (`node-pty`), sensor error, dan integrasi Cloudflare/Git.
* **Unified CLI Orchestrator (`scripts/bundle-all-platforms.js`)**: Script interaktif dan CLI otomatis untuk memvalidasi *toolchain* dan memicu *packaging* ke seluruh target.

```
                            ┌────────────────────────────────────────┐
                            │    ArtaStudio Source Codebase          │
                            │  (React UI + Express Server Daemon)    │
                            └──────────────────┬─────────────────────┘
                                               │
             ┌───────────────────┬─────────────┴───────┬───────────────────┐
             ▼                   ▼                     ▼                   ▼
    ┌─────────────────┐ ┌─────────────────┐   ┌─────────────────┐ ┌─────────────────┐
    │  [1] Web / PWA  │ │ [2] Linux       │   │ [3] Windows     │ │ [4] Android     │
    │  Vite + SW +    │ │ .AppImage       │   │ .exe (NSIS +    │ │ .apk (Capacitor │
    │  WebManifest    │ │ (Electron)      │   │ Portable)       │ │ + PRoot Debian) │
    └─────────────────┘ └─────────────────┘   └─────────────────┘ └─────────────────┘
```

---

## 2. Matriks Prasyarat & Toolchain

| Target | Toolchain Wajib | Toolchain Opsional / Rekomendasi |
| :--- | :--- | :--- |
| **PWA / Web** | Node.js >= 18, npm >= 9 | Nginx / Caddy / Cloudflare Pages |
| **Linux .AppImage** | Node.js >= 18, npm, `electron-builder` | FUSE (`libfuse2`), Docker (untuk build CI) |
| **Windows .exe** | Node.js >= 18, npm, `electron-builder` | Wine / Mono (jika cross-compile dari Linux) |
| **Android .apk** | Node.js, JDK 17/21, Android SDK (API 34+), Gradle | PRoot (Termux), `@capacitor/cli` |

Jalankan validasi dependensi sistem secara instan menggunakan:
```bash
node scripts/bundle-all-platforms.js --check
```

---

## 3. Target [1]: Web Client & Progressive Web App (PWA)

### 3.1 Karakteristik Teknis
* **Vite Production Bundler**: Menghasilkan aset minified CSS/JS berkinerja tinggi di `client/dist` dan disinkronkan ke root `dist/`.
* **Web App Manifest (`manifest.webmanifest`)**: Mendefinisikan metadata standalone, nama aplikasi, orientasi, serta icon SVG maskable resolusi tinggi (`theme_color: #f59e0b`, `background_color: #0a0f19`).
* **Service Worker (`sw.js`)**: Menyediakan caching strategi stale-while-revalidate untuk aset statis dan halaman fallback offline ketika koneksi terputus.

### 3.2 Langkah Build
```bash
# Opsi A: Menggunakan unified orchestrator
node scripts/bundle-all-platforms.js 1
# atau
node scripts/bundle-all-platforms.js --target=pwa

# Opsi B: Menggunakan npm build langsung
npm run build
```

### 3.3 Verifikasi Output
Pastikan berkas-berkas berikut tersedia di `client/dist/` dan `dist/`:
* `index.html` — Entry point HTML
* `manifest.webmanifest` — Metadata PWA
* `sw.js` — Service worker offline cache
* `assets/index-*.js` & `assets/index-*.css` — Bundle minified

### 3.4 Distribusi & Hosting
* **Production Static Hosting**: Unggah direktori `client/dist` ke Cloudflare Pages, Vercel, Netlify, atau Nginx.
* **Self-Hosted Daemon**: Jalankan server terintegrasi ArtaStudio via:
  ```bash
  node bin/artastudio.js
  ```
  Buka browser pada `http://localhost:4000` dan klik prompt browser **"Install ArtaStudio"** untuk memasangnya sebagai aplikasi desktop/mobile independen tanpa frame browser.

---

## 4. Target [2]: Linux (.AppImage)

### 4.1 Karakteristik Teknis
* Menggunakan **Electron Builder** dengan konfigurasi di `desktop/electron-builder.json`.
* Menghasilkan binary mandiri `.AppImage` yang dapat langsung dieksekusi di hampir semua distribusi Linux (Ubuntu, Debian, Fedora, Arch) tanpa dependensi library eksternal.
* Membungkus backend Node.js dan antarmuka web ke dalam satu proses desktop dengan icon dan `.desktop` entry.

### 4.2 Langkah Build
1. Pastikan dependensi Electron telah terpasang:
   ```bash
   npm install --save-dev electron electron-builder
   ```
2. Jalankan build via CLI orchestrator:
   ```bash
   node scripts/bundle-all-platforms.js 2
   # atau
   node scripts/bundle-all-platforms.js --target=linux
   ```
3. Atau jalankan Electron Builder secara manual:
   ```bash
   npm run build
   npx electron-builder --linux AppImage --config desktop/electron-builder.json
   ```

### 4.3 Verifikasi & Eksekusi Output
Output binary akan berada di:
```bash
dist-desktop/ArtaStudio-1.0.0.AppImage
```

Beri izin eksekusi dan jalankan:
```bash
chmod +x dist-desktop/ArtaStudio-*.AppImage
./dist-desktop/ArtaStudio-*.AppImage
```

> **Catatan Lingkungan Sandbox**: Jika dijalankan di container Docker atau distro tanpa unprivileged user namespaces aktif, tambahkan flag:
> ```bash
> ./dist-desktop/ArtaStudio-*.AppImage --no-sandbox
> ```

---

## 5. Target [3]: Windows (.exe Installer & Portable)

### 5.1 Karakteristik Teknis
* **NSIS Installer (`ArtaStudio Setup 1.0.0.exe`)**: Setup wizard lengkap dengan opsi pemilihan folder instalasi, desktop shortcut, start menu entry, dan uninstaller bersih.
* **Portable Executable (`ArtaStudio 1.0.0.exe`)**: Executable mandiri tanpa instalasi; cocok dijalankan langsung dari USB drive atau folder pengguna tanpa hak akses administrator (`requestedExecutionLevel: asInvoker`).

### 5.2 Langkah Build
#### A. Build di Windows Native (Direkomendasikan)
```cmd
npm install
npm run build
node scripts/bundle-all-platforms.js 3
:: atau manual via:
npx electron-builder --win nsis portable --config desktop/electron-builder.json
```

#### B. Cross-Compile dari Linux Host
Gunakan script otomatis yang telah disediakan:
```bash
# Jalankan via orchestrator:
node scripts/bundle-all-platforms.js 3

# Atau via bash wrapper:
bash scripts/build-windows.sh
```
*Catatan*: Jika mengompilasi NSIS dari Linux, instal Wine atau Mono terlebih dahulu:
```bash
sudo apt-get update && sudo apt-get install -y wine mono-devel
```

### 5.3 Verifikasi Output
Berkas installer tersimpan di:
* `dist-desktop/ArtaStudio Setup 1.0.0.exe` (NSIS Installer)
* `dist-desktop/ArtaStudio 1.0.0.exe` (Portable)

---

## 6. Target [4]: Android (.apk dengan PRoot Debian Runtime)

### 6.1 Latar Belakang Arsitektur & Tantangan Android
Menjalankan sistem IDE/Studio penuh (Node.js compiler, `node-pty` terminal shell, git client, Python/build tools) di Android standar dibatasi oleh:
1. **SELinux Policy & noexec**: Partisi `/data/data/<app>` dimount dengan aturan keamanan yang melarang eksekusi binary sembarang.
2. **Ketiadaan Root / Chroot**: Pengguna umum tidak memiliki hak `chroot` root Linux.
3. **Bionic Libc vs Glibc**: Node.js standar dan modul native C++ (`node-pty`) membutuhkan glibc standar Linux, bukan Bionic libc Android.

### 6.2 Solusi Arsitektur PRoot Debian
ArtaStudio mengatasi batasan di atas dengan pendekatan **User-Space System Call Virtualization**:
1. **PRoot Engine (`ptrace`)**: Mencegat system call kernel di user-space untuk memetakan path dan mensimulasikan root UID 0 (`--root-id` / `-0`).
2. **Minimal Debian Rootfs (Bookworm/Debian 12)**: Menyediakan glibc lengkap, apt package manager, compiler toolchains, dan Node.js runtime.
3. **Filesystem Bind Mounts (`--bind`)**:
   * Menghubungkan `/dev`, `/proc`, `/sys` Android ke rootfs Debian.
   * Melakukan bind mount folder proyek ArtaStudio ke `/data` dan rootfs Debian.
4. **Capacitor Hybrid Bridge**:
   * WebView native menampilkan antarmuka React.
   * Script background (`android/setup-proot.sh` dan `scripts/debian-entrypoint.sh`) menjalankan backend daemon Node.js di port `4000`.
   * Antarmuka WebView berkomunikasi secara lokal via `http://localhost:4000` dan WebSocket `ws://localhost:4000`.

```
┌─────────────────────────────────────────────────────────────┐
│                    Android OS (Linux Kernel)                │
│  ┌───────────────────────────────────────────────────────┐  │
│  │             Capacitor Android Native Container        │  │
│  │  ┌────────────────────────┐  ┌─────────────────────┐  │  │
│  │  │    Android WebView     │  │  PRoot Virtual Env  │  │  │
│  │  │   (React SPA Client)   │  │  (Debian 12 ARM64)   │  │  │
│  │  │                        │  │                     │  │  │
│  │  │   http://127.0.0.1:4000│  │  • Node.js Backend  │  │  │
│  │  │◄───────────────────────┼──┼─► • node-pty & Git   │  │  │
│  │  │   ws://127.0.0.1:4000  │  │  • Autonomous Agents│  │  │
│  │  └────────────────────────┘  └─────────────────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 6.3 Skrip Pendukung Terintegrasi
* `android/setup-proot.sh`: Mengunduh rootfs Debian ARM64/x86_64, mengonfigurasi DNS/hosts, dan mengeksekusi daemon Node.js dengan fake root.
* `scripts/init-embedded-debian.sh`: Menyiapkan dan memprovisioning rootfs minimal Debian secara offline/online.
* `scripts/debian-entrypoint.sh`: Entrypoint container Debian dengan port probing otomatis dan health check.
* `scripts/build-apk.sh`: Script packaging end-to-end yang mengompilasi web assets, melakukan `cap sync`, dan menjalankan Gradle.

### 6.4 Langkah Build APK
1. Pastikan Android SDK dan JDK 17 terkonfigurasi:
   ```bash
   export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
   export ANDROID_HOME=$HOME/Android/Sdk
   export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools
   ```
2. Jalankan build via CLI orchestrator:
   ```bash
   node scripts/bundle-all-platforms.js 4
   # atau
   node scripts/bundle-all-platforms.js --target=android
   ```
3. Atau jalankan alur manual:
   ```bash
   # Build Web assets
   npm run build
   # Sync ke Capacitor Android
   npx cap sync android
   # Compile APK Debug via Gradle
   cd android && ./gradlew assembleDebug
   ```

### 6.5 Output & Pemasangan APK
Hasil kompilasi APK terletak di:
```bash
android/app/build/outputs/apk/debug/app-debug.apk
```

Pasang ke perangkat Android via ADB:
```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 7. Target [5]: Unified Multiplatform Orchestrator

Script `scripts/bundle-all-platforms.js` adalah pusat orkestrasi satu pintu (*single pane of glass*) untuk seluruh siklus build.

### 7.1 Mode Interaktif
Jalankan tanpa argumen pada terminal interaktif:
```bash
node scripts/bundle-all-platforms.js
```
Menu interaktif akan tampil:
```
┌────────────────────────────────────────────────────────────────────────┐
│      ArtaStudio - Multiplatform Packaging & Bundle Suite               │
│      Build once, distribute everywhere with autonomous agents          │
└────────────────────────────────────────────────────────────────────────┘

=== System Toolchain Verification ===
  npm / Node.js                [✔ Available] (node 22.23.3, npm 10.9.9)
  electron / electron-builder  [✔ Available] (version 26.18.0)
  gradle / gradlew             [✔ Available] (Gradle Wrapper)
  sdkmanager / Android SDK     [✔ Available] (SDK: /opt/android-sdk)
  proot / Debian Runtime       [✔ Available] (Embedded PRoot script ready)
──────────────────────────────────────────────────────────────────────
Select multiplatform target to package:
  [1] Build Web Client & PWA Manifest
  [2] Package Linux (.AppImage)
  [3] Package Windows (.exe)
  [4] Package Android (.apk with PRoot Debian)
  [5] Bundle All Targets
  [c] Check Toolchain Status
  [0] Exit
```

### 7.2 Mode Non-Interaktif / CI/CD
Gunakan opsi flag atau nomor positional:
```bash
# Validasi toolchain saja
node scripts/bundle-all-platforms.js --check

# Build target individual
node scripts/bundle-all-platforms.js --target=pwa
node scripts/bundle-all-platforms.js --target=linux
node scripts/bundle-all-platforms.js --target=windows
node scripts/bundle-all-platforms.js --target=android

# Bundle seluruh platform secara sekuensial
node scripts/bundle-all-platforms.js --target=all
```

Setiap eksekusi `Bundle All Targets` menghasilkan laporan status tabel (*Scorecard*) yang merangkum durasi eksekusi, status lolos/gagal, serta path berkas output dari masing-masing platform.

---

## 8. Panduan Troubleshooting & FAQ

### PWA / Web Client
* **Masalah**: Service worker tidak terdaftar atau cache tidak terupdate.
* **Solusi**: Pastikan aplikasi disajikan melalui HTTPS atau `http://localhost`. Pada Chrome DevTools, buka tab **Application** -> **Service Workers** -> centang **Update on reload**.

### Linux .AppImage
* **Masalah**: Pesan error `Cannot compute electron version from installed node modules`.
* **Solusi**: Pasang Electron dan Electron Builder di `devDependencies`:
  ```bash
  npm install --save-dev electron electron-builder
  ```
* **Masalah**: AppImage gagal dibuka di distro Ubuntu 24.04 (FUSE3 vs FUSE2).
* **Solusi**: Pasang `libfuse2`: `sudo apt install libfuse2`, atau jalankan dengan parameter `--appimage-extract-and-run`.

### Windows .exe
* **Masalah**: Build NSIS dari Linux gagal dengan error `makensis not found`.
* **Solusi**: Paket `electron-builder` menyertakan binary NSIS internal, namun Wine diperlukan pada beberapa konfigurasi cross-platform: `sudo apt install wine64`.

### Android .apk & PRoot
* **Masalah**: `gradlew: command not found` saat menjalankan build Android.
* **Solusi**: Pastikan proyek native Android telah diinisialisasi dengan `npx cap add android` di root repository.
* **Masalah**: Node server di dalam PRoot tidak bisa diakses dari WebView.
* **Solusi**: Periksa apakah konfigurasi `cleartext: true` telah aktif di `capacitor.config.json` dan port `4000` tidak terblokir oleh aplikasi lain.
