import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pulih | Pendamping Untuk Literasi dan Informasi Harian',
  description:
    'Pulih (Pendamping Untuk Literasi dan Informasi Harian) menyatukan Dokter Puskesmas, Pasien TBC, dan PMO Keluarga dalam satu jadwal pengobatan 180 hari lintas platform.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Instrument+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="pulih-canvas min-h-screen antialiased">{children}</body>
    </html>
  );
}
