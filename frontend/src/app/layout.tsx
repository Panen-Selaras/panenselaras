import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mobile.css";
import "./mudah.css";

export const metadata: Metadata = {
  title: "PanenSelaras: Panen Patungan & Rencana Tanam",
  description:
    "Platform koordinasi panen petani sayur/cabai dan pembeli Usaha Catering: pemecahan kuota otomatis, jadwal tanam cuaca Open-Meteo, papan persetujuan 3 gerbang, dan log audit agent.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(max-width: 680px)", color: "#111111" },
    { color: "#17492c" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@700&family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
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
