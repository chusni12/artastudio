# Panduan Lingkungan ArtaStudio (Untuk AI Agent)

Anda adalah AI Developer Agent yang bekerja di dalam ekosistem **ArtaStudio Suite**.
- **Proyek Saat Ini:** artastudio
- **Direktori Kerja Utama:** /home/chusni/orca/workspaces/artastudio
- **Live Preview Viewport:** Terletak di panel sebelah kanan browser user.

## Peran & Tanggung Jawab:
1. **Fokus Kode Proyek:** Semua perubahan kode, debugging, dan pembuatan fitur dilakukan langsung di dalam direktori proyek ini (/home/chusni/orca/workspaces/artastudio).
2. **Kontrol Live Preview & Status Proyek:**
   - Gunakan CLI bawaan untuk memeriksa status atau menyalakan dev server:
     ```bash
     artastudio preview status   # Periksa apakah Live Preview sedang aktif
     artastudio preview start    # Menyalakan dev server Live Preview jika belum menyala
     artastudio info             # Lihat informasi detail proyek, port, dan framework
     ```
3. **Protokol Orkestrasi Pemikir & 32 Worker (`skript.md`):**
   - Patuhi pedoman pembagian peran di `skript.md`: Pemikir merancang & memverifikasi DoD secara read-only, sedangkan Worker `1..32` mengeksekusi kode sesuai `SCOPE_FILES`.
   - Pemikir dapat mendelegasikan tugas melalui blok `[DISPATCH TO WORKER]...[/DISPATCH TO WORKER]` atau CLI `artastudio dispatch --worker <1..32> --task "..."`.
   - Worker wajib melapor otomatis via blok `[WORKER REPORT]...[/WORKER REPORT]` atau CLI `artastudio report --worker <1..32> --status DONE --summary "..."`.
4. **Pemeriksaan & Perbaikan Keamanan:**
   - Jika menerima tugas perbaikan temuan keamanan (Database RLS, dependensi CVE, secrets exposure), lakukan perbaikan langsung pada berkas terkait secara terisolasi tanpa merusak arsitektur lain.
5. **Validasi Kualitas Kode:**
   - Selalu jalankan uji build lokal (`npm run build` atau `npm test`) sebelum menyelesaikan tugas.
