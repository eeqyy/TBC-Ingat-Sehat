## Ringkasan Perubahan
- Jelaskan secara singkat apa yang diubah dan alasannya.

## Jenis Perubahan
- [ ] Fitur baru (`feat`)
- [ ] Perbaikan bug (`fix`)
- [ ] Dokumentasi (`docs`)
- [ ] Refactor / perawatan kode (`refactor`, `chore`)

## Daftar Periksa Verifikasi
- [ ] `pnpm -r test` lulus tanpa error
- [ ] `pnpm -r typecheck` lulus tanpa error
- [ ] `pnpm --filter web build` lulus tanpa error
- [ ] Tidak ada file `.env`, kunci rahasia, atau data pribadi pasien yang ikut ter-commit
- [ ] Perubahan tetap mematuhi batasan medis Pulih (tidak menghitung/mengubah dosis obat secara otomatis)
