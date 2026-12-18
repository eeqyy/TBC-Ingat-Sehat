import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'INGAT OBAT | Sahabat Pendamping Pengobatan TBC',
  description:
    'Aplikasi pendamping minum obat Tuberkulosis lintas platform untuk Dokter, Pasien, dan Pengawas Minum Obat (PMO).',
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
          href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@700&family=Instrument+Sans:wght@400;500&family=DM+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="dose-paper min-h-screen antialiased">{children}</body>
    </html>
  );
}
