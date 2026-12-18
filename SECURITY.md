# Kebijakan Keamanan — Pulih

## Prinsip Perlindungan Data & Akses
- Autentikasi dan kontrol akses antarperan (**Dokter**, **Pasien**, **PMO**) ditegakkan di tingkat database melalui **Supabase Row Level Security (RLS)** dan trigger `handle_new_user`.
- Pendaftaran publik dibatasi hanya untuk peran `patient` dan `pmo`; akun `doctor` hanya dapat di-provision oleh administrator sistem.
- Kredensial proyek disimpan melalui environment variables (`.env.local` / `.env` / Vercel Environment Variables / Supabase Secrets) dan tidak pernah disimpan di repositori Git.

## Batasan Medis
Pulih bukan perangkat diagnosis medis dan tidak pernah menghitung atau mengubah dosis obat. Seluruh jadwal pengobatan berasal dari tenaga kesehatan.

## Pelaporan Kerentanan
Jika Anda menemukan celah keamanan (misalnya kebocoran RLS, bypass peran, atau paparan kredensial):
1. Jangan membuka issue publik yang memaparkan detail eksploitasi.
2. Laporkan langsung ke pengelola repositori (Kelompok 1 Sistem Multimedia — ITG Peduli TBC) melalui saluran privat atau fitur **GitHub Security Advisories** pada repositori ini.
3. Sertakan langkah reproduksi minimal dan dampak yang ditemukan agar dapat segera diperbaiki.
