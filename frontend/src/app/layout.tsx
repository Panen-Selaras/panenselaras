import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mudah.css";

export const metadata: Metadata = {
  title: "PanenSelaras: Panen Patungan untuk Dapur",
  description:
    "Platform koordinasi panen petani sayur/cabai dan pembeli Usaha Catering: pembagian pesanan otomatis, persetujuan petani dan ketua, serta catatan kerja sistem.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f6b3e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        {children}
      </body>
    </html>
  );
}
