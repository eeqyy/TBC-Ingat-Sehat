# Panduan Kontribusi — Pulih

Terima kasih telah berkontribusi pada pengembangan **Pulih (Pendamping Untuk Literasi dan Informasi Harian)**.

## Prasyarat Lingkungan
- **Node.js** `>= 20` (disarankan sesuai [.nvmrc](.nvmrc))
- **pnpm** `>= 9` (workspace package manager)

## Alur Kerja Pengembangan
1. Buat branch baru dari `main` dengan penamaan deskriptif:
   - `feat/<nama-fitur>`
   - `fix/<nama-perbaikan>`
   - `docs/<nama-dokumentasi>`
2. Jalankan instalasi dari root monorepo:
   ```bash
   pnpm install
   ```
3. Gunakan format *Conventional Commits* pada pesan commit:
   - `feat(web): ...`
   - `fix(mobile): ...`
   - `docs: ...`
   - `chore(ci): ...`
4. Sebelum membuka Pull Request, jalankan verifikasi lengkap dari root:
   ```bash
   pnpm run verify
   ```

## Aturan Keamanan & Batasan Medis
- **Jangan pernah commit** file `.env`, `.env.local`, service role key, atau data pasien nyata.
- Seluruh perubahan skema database harus menjaga kebijakan **Row Level Security (RLS)** dan tidak membuka pendaftaran publik untuk peran `doctor`.
- **Batasan Medis:** Pulih hanya membantu pengingat jadwal, literasi, dan pencatatan kepatuhan harian. Jangan menambahkan logika yang menghitung, menentukan, atau mengubah dosis obat secara otomatis.
