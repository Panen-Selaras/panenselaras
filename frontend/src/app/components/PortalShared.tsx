"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ikon, type NamaIkon, PetiPanen } from "./Panen";
import { isOrderHistory, type DeliveryStatus, type PublicUser, type Role, type ScopedAppState, type WeatherWeek } from "@/lib/types";

export const LOCATION_PRESETS = [
  { label: "Magelang Tengah", lat: -7.562, lng: 110.274, address: "Jl. Pemuda No. 45, Magelang Tengah" },
  { label: "Mertoyudan (Utara)", lat: -7.521, lng: 110.232, address: "Mertoyudan, Kab. Magelang" },
  { label: "Muntilan (Selatan)", lat: -7.596, lng: 110.285, address: "Muntilan, Kab. Magelang" },
  { label: "Desa Sukamaju (Barat)", lat: -7.542, lng: 110.244, address: "Desa Sukamaju" },
  { label: "Desa Tamanagung (Selatan)", lat: -7.598, lng: 110.278, address: "Desa Tamanagung, Muntilan" },
];

export const DELIVERY_STEPS: { key: DeliveryStatus; title: string; desc: string }[] = [
  { key: "disiapkan", title: "1. Disiapkan", desc: "Panen dikemas petani" },
  { key: "dijemput", title: "2. Dijemput", desc: "Panen dimuat di desa" },
  { key: "dalam-perjalanan", title: "3. Dikirim", desc: "Menuju Usaha Catering" },
  { key: "diterima", title: "4. Diterima", desc: "Dikonfirmasi pembeli" },
];

export function teksBersih(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function DeadlineBadge({ deadlineAt, label = "Batas jawab petani" }: { deadlineAt?: string; label?: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!deadlineAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [deadlineAt]);

  if (!deadlineAt) return null;
  const targetMs = Date.parse(deadlineAt);
  if (!Number.isFinite(targetMs)) return null;

  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec === 0) {
    return <span className="badge badge-gagal">{label}: Waktu habis</span>;
  }

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}h`);
  if (hours > 0 || days > 0) parts.push(`${String(hours).padStart(2, "0")}j`);
  parts.push(`${String(mins).padStart(2, "0")}m`);
  parts.push(`${String(secs).padStart(2, "0")}d`);

  const cls = diffSec <= 300 ? "badge-gagal" : "badge-menunggu";
  return (
    <span className={`badge ${cls}`} title={`Batas akhir: ${new Date(targetMs).toLocaleString("id-ID")}`}>
      {label}: {parts.join(" ")}
    </span>
  );
}

export function useCountUp(value: number, duration = 650): number {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return display;
}

export function Angka({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) {
  const v = useCountUp(value);
  return (
    <span>
      {prefix}
      {v.toLocaleString("id-ID")}
      {suffix}
    </span>
  );
}

export function BadgeStatus({ status }: { status: string }) {
  const map: Record<string, { cls: string; label: string }> = {
    menunggu: { cls: "badge-menunggu", label: "Menunggu" },
    disetujui: { cls: "badge-disetujui", label: "Disetujui" },
    keluar: { cls: "badge-keluar", label: "Keluar" },
    "menunggu-persetujuan-ketua": { cls: "badge-menunggu", label: "Menunggu Persetujuan Ketua" },
    "menunggu-kuota": { cls: "badge-menunggu", label: "Gerbang 2 · Menunggu petani" },
    "menunggu-konfirmasi-pembeli": { cls: "badge-menunggu", label: "Konfirmasi Catering · Stok parsial" },
    "menunggu-ketua": { cls: "badge-info", label: "Konfirmasi Ketua · Ajukan harga" },
    "menunggu-kontrak": { cls: "badge-info", label: "Gerbang 3 · Tinjau Pembeli" },
    "kontrak-terbit": { cls: "badge-disetujui", label: "Kontrak terbit" },
    gagal: { cls: "badge-gagal", label: "Gagal" },
    belum: { cls: "badge-info", label: "Belum mulai" },
    disiapkan: { cls: "badge-menunggu", label: "Disiapkan" },
    dijemput: { cls: "badge-jemput-dijemput", label: "Dijemput" },
    "dalam-perjalanan": { cls: "badge-info", label: "Dalam perjalanan" },
    diterima: { cls: "badge-disetujui", label: "Diterima Catering" },
  };
  const m = map[status] ?? { cls: "badge-info", label: status };
  return <span className={`badge ${m.cls}`}>{m.label}</span>;
}

export function LogoMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 40 V23" stroke="#a3e635" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M24 26 C24 16 17 11 8 11 C8 20 14 27 24 26 Z" fill="#a3e635" />
      <path d="M24 22 C24 13 30 8 40 8 C40 17 34 23 24 22 Z" fill="#ffffff" />
      <circle cx="24" cy="40" r="3" fill="#ffffff" />
    </svg>
  );
}

export function IkonCuaca({ condition }: { condition: WeatherWeek["condition"] }) {
  if (condition === "cerah") {
    return (
      <svg className="cuaca-ikon" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="6.5" fill="#facc15" stroke="#152818" strokeWidth="2" />
        <path
          d="M16 3v3M16 26v3M3 16h3M26 16h3M6.8 6.8l2.2 2.2M23 23l2.2 2.2M25.2 6.8L23 9M9 23l-2.2 2.2"
          stroke="#152818"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (condition === "berawan") {
    return (
      <svg className="cuaca-ikon" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="11.5" cy="11.5" r="4.5" fill="#facc15" stroke="#152818" strokeWidth="1.8" />
        <path
          d="M10.5 24h13.2a4.5 4.5 0 0 0 .4-9 6.2 6.2 0 0 0-12-1.2A4.8 4.8 0 0 0 10.5 24Z"
          fill="#ffffff"
          stroke="#152818"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (condition === "hujan-ringan") {
    return (
      <svg className="cuaca-ikon" viewBox="0 0 32 32" aria-hidden="true">
        <path
          d="M9 19.5h14.2a4.3 4.3 0 0 0 .4-8.6 6 6 0 0 0-11.6-1.1A4.6 4.6 0 0 0 9 19.5Z"
          fill="#ffffff"
          stroke="#152818"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 23.5l-1.3 3.5M17 23.5l-1.3 3.5M22.5 23.5l-1.3 3.5"
          stroke="#0c4a6e"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg className="cuaca-ikon" viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M8.5 18.5h15a4.3 4.3 0 0 0 .4-8.6 6 6 0 0 0-11.6-1.1A4.6 4.6 0 0 0 8.5 18.5Z"
        fill="#bae6fd"
        stroke="#152818"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 19l-2.4 4.5h3.2L15 28.5"
        stroke="#c2410c"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path d="M10 22l-1.4 4M22.5 22l-1.4 4" stroke="#0c4a6e" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

const WARNA_CONFETTI = ["#a3e635", "#1f6f3d", "#facc15", "#0c4a6e", "#152818"];

export function Confetti({ putaran }: { putaran: number }) {
  if (putaran === 0) return null;
  return (
    <div className="confetti-lapisan" key={putaran} aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => {
        const acak = (n: number) => {
          const x = Math.sin((putaran * 131 + i * 57 + n * 17) * 12.9898) * 43758.5453;
          return x - Math.floor(x);
        };
        return (
          <span
            key={i}
            className="confetti-butir"
            style={{
              left: `${acak(1) * 100}%`,
              width: `${7 + acak(2) * 7}px`,
              height: `${10 + acak(3) * 9}px`,
              background: WARNA_CONFETTI[i % WARNA_CONFETTI.length],
              animationDelay: `${acak(4) * 0.45}s`,
              borderRadius: acak(5) > 0.6 ? "50%" : "3px",
            }}
          />
        );
      })}
    </div>
  );
}

export function WeatherGrid({
  weather,
  source,
  headingLevel = "h3",
}: {
  weather: WeatherWeek[];
  source: "open-meteo" | "estimasi";
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <div>
      <Heading className="sub-judul">
        Cuaca kelompok • {weather.some(w=>w.source==="open-meteo")?"prakiraan dan estimasi":"estimasi lokal"}
      </Heading>
      <div className="cuaca-grid">
        {weather.slice(0, 12).map((w) => (
          <div key={w.week} className={`cuaca-sel ${w.condition}`}>
            <div className="cuaca-atas">
              <span className="teks-kecil">Minggu {w.week}</span>
              <IkonCuaca condition={w.condition} />
            </div>
            <div>
              {w.condition === "cerah"
                ? "Cerah"
                : w.condition === "berawan"
                  ? "Berawan"
                  : w.condition === "hujan-ringan"
                    ? "Hujan ringan"
                    : "Hujan lebat"}
            </div>
            <div className="redup">
              {w.rainMm} mm · {w.tempC}°C
              <div className="teks-kecil">{w.source==="open-meteo"?"Open-Meteo":"Estimasi"}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function computeGates(state: ScopedAppState | null) {
  if (!state) return null;
  const schedule = state.schedules[0];
  const order = state.orders.find((o) => !isOrderHistory(o)) ?? state.orders[0];
  const g1 = !schedule ? "belum" : schedule.status === "disetujui" ? "disetujui" : "menunggu";
  const g2 = !order
    ? "belum"
    : order.status === "gagal"
      ? "gagal"
      : order.status === "menunggu-persetujuan-ketua"
        ? "belum"
        : order.status === "menunggu-kuota" || order.status === "menunggu-konfirmasi-pembeli"
          ? "menunggu"
          : "disetujui";
  const g3 = !order
    ? "belum"
    : order.status === "menunggu-persetujuan-ketua" || order.status === "menunggu-ketua"
      ? "menunggu"
      : order.status === "menunggu-kontrak" || order.status === "kontrak-terbit"
        ? "disetujui"
        : "belum";
  const g4 = !order
    ? "belum"
    : order.status === "kontrak-terbit"
      ? "disetujui"
      : order.status === "menunggu-kontrak"
        ? "menunggu"
        : "belum";
  const selesai = [g1, g2, g3, g4].filter((g) => g === "disetujui").length;
  return { g1, g2, g3, g4, selesai, schedule, order };
}

const ROLE_LABEL: Record<Role, string> = {
  pembeli: "Portal Pembeli (Usaha Catering)",
  ketua: "Portal Ketua Kelompok",
  petani: "Portal Petani",
  juri: "Portal Audit Juri",
};

const ROLE_SHORT: Record<Role, string> = {
  pembeli: "Pembeli Catering",
  ketua: "Ketua Kelompok",
  petani: "Petani Mitra",
  juri: "Audit Juri",
};

const ROLE_HOME: Record<Role, string> = {
  pembeli: "/pembeli",
  ketua: "/ketua",
  petani: "/petani",
  juri: "/juri",
};

export function FieldArt({
  index = 0,
  className = "ps-art",
}: {
  index?: number;
  className?: string;
}) {
  const palettes = [
    ["#dcead6", "#82a974", "#266042"],
    ["#faebc8", "#cea55e", "#7f551e"],
    ["#d8eaec", "#6ca69c", "#205e54"],
  ] as const;
  const [sky, hill, field] = palettes[Math.abs(index) % 3];
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 400 125" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="125" fill={sky} />
      <circle cx={300 - (Math.abs(index) % 3) * 90} cy="38" r="25" fill="#fac75b" />
      <path fill={hill} d="M0 64 85 18Q96 12 116 23L217 68 312 38 400 60V125H0Z" />
      <path fill="#bfd477" d="M0 56Q90 42 300 118L400 125H0Z" />
      <path fill={field} d="M0 125Q160 60 400 64V125Z" />
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          fill="none"
          stroke="#d6e697"
          strokeWidth="4"
          d={`M${50 + i * 93} 129Q${222 + i * 47} ${73 + i * 10} 405 ${72 + i * 12}`}
        />
      ))}
      <path fill="#fff6da" d="M203 76V55L222 40 244 55V76Z" />
      <path fill="#dda456" d="M244 55H279V76H244Z" />
      <path fill="#ae4f30" d="M195 56 222 34H262L286 56H241L222 43 206 56Z" />
      <g fill="#234c30">
        <path d="M217 76V61H228V76Z" />
        <ellipse cx="181" cy="52" rx="8" ry="26" />
        <ellipse cx="161" cy="59" rx="6" ry="19" />
      </g>
    </svg>
  );
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function GuestHeader({
  activeNav = "katalog",
  user = null,
  subtitle = "Pasokan panen segar langsung dari kelompok tani desa",
}: {
  activeNav?: "katalog" | "tentang" | "login";
  user?: PublicUser | null;
  subtitle?: string;
}) {
  return (
    <header className="topbar">
      <Link href="/" className="logo">
        <div className="logo-mark" aria-hidden="true">
          <LogoMark />
        </div>
        <div>
          <div className="logo-title">PanenSelaras</div>
          <p>{subtitle}</p>
        </div>
      </Link>
      <nav className="topbar-nav nav-tamu" aria-label="Menu utama">
        <Link href="/" className={`nav-link${activeNav === "katalog" ? " aktif" : ""}`}>
          <Ikon nama="belanja" />
          Katalog
        </Link>
        <Link href="/tentang" className={`nav-link${activeNav === "tentang" ? " aktif" : ""}`}>
          <Ikon nama="info" />
          Cara kerja
        </Link>
        {user ? (
          <>
            <Link href={ROLE_HOME[user.role]} className="btn btn-utama">
              <Ikon nama="pesanan" />
              Buka {ROLE_SHORT[user.role]}
            </Link>
            <Link href="/login" className="chip-akun">
              <Ikon nama="akun" />
              Ganti akun
            </Link>
          </>
        ) : (
          <>
            <Link href="/login" className={`chip-akun${activeNav === "login" ? " aktif" : ""}`}>
              <Ikon nama="akun" />
              Masuk
            </Link>
            <Link href="/login?mode=register" className="btn btn-utama">
              <Ikon nama="anggota" />
              Daftar akun
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

export function PortalHeader({
  state,
  subtitle,
  extraAction,
  onResetDemo,
  onRefresh,
  onLogout,
  busy,
}: {
  state: ScopedAppState;
  subtitle: string;
  extraAction?: React.ReactNode;
  onResetDemo?: () => void;
  onRefresh: () => void;
  onLogout: () => void;
  busy: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (!menuWrapRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <Link href="/" className="logo" aria-label="PanenSelaras Beranda">
        <div className="logo-mark" aria-hidden="true">
          <LogoMark />
        </div>
        <div>
          <h1>PanenSelaras</h1>
          <p>{subtitle}</p>
        </div>
      </Link>
      <div className="topbar-nav">
        <Link href="/tentang" className="nav-link">
          Cara kerja
        </Link>
        {extraAction}
        <div className="account-menu-wrap" ref={menuWrapRef}>
          <button
            type="button"
            className="account-trigger"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label={`Menu akun ${state.user.name}`}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="account-avatar" aria-hidden="true">
              {initialsOf(state.user.name)}
            </span>
            <span className="account-trigger-meta">
              <strong>{state.user.name}</strong>
              <span>{ROLE_SHORT[state.user.role]}</span>
            </span>
            <svg className="account-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M5.5 7.5 10 12l4.5-4.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {menuOpen && (
            <div className="account-dropdown" role="menu" aria-label="Menu akun pengguna">
              <div className="account-dropdown-head">
                <div className="ps-row">
                  <span className={`role-pill ${state.user.role}`}>{ROLE_LABEL[state.user.role]}</span>
                </div>
                <strong>{state.user.name}</strong>
                <span>
                  {state.user.email}
                  {state.user.groupLabel ? ` · ${state.user.groupLabel}` : ""}
                </span>
                <span className="sync-pill" style={{ width: "fit-content", marginTop: "0.2rem" }}>
                  <span className="sync-dot" aria-hidden="true" />
                  Sinkron otomatis · 5 dtk
                </span>
              </div>
              <div className="account-dropdown-list">
                <button
                  type="button"
                  role="menuitem"
                  className="account-dropdown-item"
                  disabled={busy}
                  onClick={() => {
                    setMenuOpen(false);
                    onRefresh();
                  }}
                >
                  <span>Segarkan data</span>
                </button>
                {onResetDemo && (
                  <button
                    type="button"
                    role="menuitem"
                    className="account-dropdown-item"
                    disabled={busy}
                    onClick={() => {
                      setMenuOpen(false);
                      onResetDemo();
                    }}
                  >
                    <span>Reset data demo</span>
                  </button>
                )}
                <Link
                  href="/tentang"
                  role="menuitem"
                  className="account-dropdown-item"
                  onClick={() => setMenuOpen(false)}
                >
                  <span>Cara kerja sistem</span>
                </Link>
                <Link
                  href="/login"
                  role="menuitem"
                  className="account-dropdown-item"
                  onClick={() => setMenuOpen(false)}
                >
                  <span>Ganti akun</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  className="account-dropdown-item bahaya"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function PortalTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
}: {
  /** `label` dipakai di desktop; `singkat`, `ikon`, dan `jumlah` dipakai menu bawah di HP. */
  tabs: { key: T; label: string; singkat: string; ikon: NamaIkon; jumlah?: number }[];
  activeTab: T;
  onChange: (key: T) => void;
  ariaLabel: string;
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const navRef = useRef<HTMLElement | null>(null);
  const [lainBuka, setLainBuka] = useState(false);
  // Menu bawah memuat paling banyak lima tombol; sisanya masuk "Lainnya".
  const batas = tabs.length > 5 ? 4 : tabs.length;
  const lainAktif = tabs.findIndex((t) => t.key === activeTab) >= batas;

  useEffect(() => {
    if (!lainBuka) return;
    const tutup = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !navRef.current?.contains(e.target as Node)) {
        setLainBuka(false);
      }
    };
    document.addEventListener("mousedown", tutup);
    document.addEventListener("keydown", tutup);
    return () => {
      document.removeEventListener("mousedown", tutup);
      document.removeEventListener("keydown", tutup);
    };
  }, [lainBuka]);

  const pindah = (key: T) => {
    setLainBuka(false);
    onChange(key);
    if (window.matchMedia("(max-width: 680px)").matches) window.scrollTo({ top: 0 });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = tabs[nextIdx];
      pindah(target.key);
      if (nextIdx >= batas) setLainBuka(true);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const tombol = (t: (typeof tabs)[number], idx: number) => {
    const selected = activeTab === t.key;
    return (
      <button
        key={t.key}
        ref={(el) => {
          tabRefs.current[idx] = el;
        }}
        type="button"
        role="tab"
        id={`tab-${t.key}`}
        aria-selected={selected}
        aria-controls={`panel-${t.key}`}
        tabIndex={selected ? 0 : -1}
        className={`tab${selected ? " aktif" : ""}`}
        onClick={() => pindah(t.key)}
        onKeyDown={(e) => handleKeyDown(e, idx)}
      >
        <Ikon nama={t.ikon} />
        <span className="tab-panjang">{t.label}</span>
        <span className="tab-singkat">{t.singkat}</span>
        {t.jumlah ? <span className="tab-jumlah">{t.jumlah}</span> : null}
      </button>
    );
  };

  return (
    <nav aria-label={ariaLabel} className="nav-portal" ref={navRef}>
      <div className="tabs" role="tablist" aria-label={ariaLabel}>
        {tabs.slice(0, batas).map(tombol)}
        {batas < tabs.length && (
          <div className={`tabs-lain${lainBuka ? " buka" : ""}`} role="presentation">
            {tabs.slice(batas).map((t, i) => tombol(t, batas + i))}
          </div>
        )}
      </div>
      {batas < tabs.length && (
        <button
          type="button"
          className={`tab tab-lainnya${lainAktif ? " aktif" : ""}`}
          aria-expanded={lainBuka}
          onClick={() => setLainBuka((v) => !v)}
        >
          <Ikon nama="lainnya" />
          Lainnya
        </button>
      )}
    </nav>
  );
}

export function StatusStrip({ state }: { state: ScopedAppState }) {
  const gates = useMemo(() => computeGates(state), [state]);
  if (!gates) return null;
  const labelGerbang = (status: string) =>
    status === "disetujui" ? "Selesai" : status === "menunggu" ? "Menunggu" : status === "gagal" ? "Gagal" : "Belum";
  return (
    <div className="strip-gerbang" aria-label="Status alur persetujuan">
      <span className="strip-gerbang-label">Alur persetujuan</span>
      {[
        { no: 1, nama: "Jadwal tanam", status: gates.g1 },
        { no: 2, nama: "Kuota petani", status: gates.g2 },
        { no: 3, nama: "Validasi harga", status: gates.g3 },
        { no: 4, nama: "Kontrak", status: gates.g4 },
      ].map((g) => (
        <span key={g.no} className={`pill-gerbang status-${g.status}`}>
          <span className="titik-status" aria-hidden="true">
            {g.status === "disetujui" ? "✓" : g.no === 4 ? "3b" : g.no===3 ? "3a" : g.no}
          </span>
          {g.nama}: {labelGerbang(g.status)}
        </span>
      ))}
      <span className="strip-gerbang-label">{gates.selesai} dari 4 tahap selesai</span>
    </div>
  );
}

export function NotifCard({ state }: { state: ScopedAppState }) {
  const notifSaya = state.notifications.slice(-4).reverse();
  if (notifSaya.length === 0) return null;
  return (
    <section className="kartu" style={{ marginBottom: "1.2rem" }} aria-label="Notifikasi">
      <h2 className="sub-judul">Notifikasi khusus untuk {state.user.name}</h2>
      {notifSaya.map((n) => (
        <div key={n.id} className="notif-item">
          {teksBersih(n.text)}{" "}
          <span className="redup">
            · {new Date(n.time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      ))}
    </section>
  );
}

export function GateSummaryBox({ state }: { state: ScopedAppState }) {
  const gates = useMemo(() => computeGates(state), [state]);
  if (!gates) return null;
  const labelGerbang = (status: string) =>
    status === "disetujui" ? "Selesai" : status === "menunggu" ? "Menunggu" : status === "gagal" ? "Gagal" : "Belum";
  const rows = [
    { no: "1", nama: "Jadwal tanam", status: gates.g1 },
    { no: "2", nama: "Kuota petani", status: gates.g2 },
    { no: "3a", nama: "Validasi harga", status: gates.g3 },
    { no: "3b", nama: "Kontrak", status: gates.g4 },
  ];
  return (
    <div className="ps-divider-row" aria-label="Status alur persetujuan">
      <div className="ps-row" style={{ marginBottom: "0.5rem" }}>
        <strong style={{ fontSize: "0.9rem" }}>Alur persetujuan</strong>
        <span className="teks-kecil redup">{gates.selesai}/4 selesai</span>
      </div>
      <div className="ps-gate-list">
        {rows.map((g) => (
          <div key={g.no} className={`ps-gate-row status-${g.status}`}>
            <span>
              Gerbang {g.no} · {g.nama}
            </span>
            <span>{labelGerbang(g.status)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotifSidebarList({ state }: { state: ScopedAppState }) {
  const notifSaya = state.notifications.slice(-3).reverse();
  if (notifSaya.length === 0) return null;
  return (
    <div className="ps-divider-row" aria-label="Notifikasi terbaru">
      <strong style={{ display: "block", fontSize: "0.9rem", marginBottom: "0.5rem" }}>
        Notifikasi terbaru
      </strong>
      <div className="ps-notif-feed">
        {notifSaya.map((n) => (
          <div key={n.id} className="ps-notif-entry">
            <span>{teksBersih(n.text)}</span>{" "}
            <span className="redup teks-kecil">
              · {new Date(n.time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state" role="status">
      <PetiPanen bahan={[]} />
      <strong>{title}</strong>
      <p className="redup" style={{ margin: 0, maxWidth: "52ch" }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: "0.35rem" }}>{action}</div> : null}
    </div>
  );
}

export function PortalLoadingState({ label }: { label: string }) {
  return (
    <main id="main-content" tabIndex={-1} className="shell">
      <section className="kartu state-panel" aria-live="polite" aria-busy="true">
        <div className="logo-mark" aria-hidden="true">
          <LogoMark />
        </div>
        <h1 className="judul-seksi">{label}</h1>
        <p className="redup" style={{ margin: 0 }}>
          Mengambil sesi aktif, data kelompok tani, dan status alur terbaru dari server.
        </p>
      </section>
    </main>
  );
}

export function PortalErrorState({
  title,
  message,
  onRetry,
  busy,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  busy: boolean;
}) {
  return (
    <main id="main-content" tabIndex={-1} className="shell">
      <section className="kartu state-panel" role="alert">
        <div
          className="konfirmasi-ikon"
          style={{ background: "var(--st-err-bg)", color: "var(--st-err-fg)", borderColor: "var(--merah)" }}
          aria-hidden="true"
        >
          !
        </div>
        <h1 className="judul-seksi">{title}</h1>
        <p className="redup" style={{ margin: 0 }}>
          {message}
        </p>
        <div className="aksi" style={{ justifyContent: "center" }}>
          <button type="button" className="btn btn-utama" disabled={busy} onClick={onRetry}>
            {busy ? "Memuat ulang..." : "Coba muat ulang"}
          </button>
          <Link href="/login" className="btn">
            Kembali ke halaman masuk
          </Link>
        </div>
      </section>
    </main>
  );
}

export function PortalFooter() {
  return (
    <footer className="portal-footer">
      <span>PanenSelaras: Koordinasi panen terpisah per peran dengan kendali gerbang manusia.</span>
      <div className="footer-links">
        <Link href="/">Beranda</Link>
        <Link href="/login">Ganti Akun</Link>
      </div>
    </footer>
  );
}

function useModalAccessibility(isOpen: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const modal = containerRef.current;
    const focusables = modal?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusables?.[0];
    const last = focusables?.[focusables.length - 1];
    first?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  return containerRef;
}

export function ToastModal({
  toast,
  onClose,
}: {
  toast: { text: string; error?: boolean } | null;
  onClose: () => void;
}) {
  const dialogRef = useModalAccessibility(Boolean(toast), onClose);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => onClose(), 8000);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  return (
    <div
      className="konfirmasi-lapisan"
      role="dialog"
      aria-modal="true"
      aria-labelledby="toast-dialog-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className={`konfirmasi-kartu${toast.error ? " error" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="konfirmasi-ikon" aria-hidden="true">
          {toast.error ? "!" : "✓"}
        </div>
        <h2 id="toast-dialog-title" className="konfirmasi-judul">
          {toast.error ? "Aksi Belum Berhasil" : "Konfirmasi Tercatat"}
        </h2>
        <p className="konfirmasi-teks">{toast.text}</p>
        <button type="button" className="btn btn-utama" onClick={onClose}>
          Oke, lanjut
        </button>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Batal",
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useModalAccessibility(open, onCancel);
  if (!open) return null;

  return (
    <div
      className="konfirmasi-lapisan"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div ref={dialogRef} className="konfirmasi-kartu error" onClick={(e) => e.stopPropagation()}>
        <div className="konfirmasi-ikon" aria-hidden="true">
          !
        </div>
        <h2 id="confirm-dialog-title" className="konfirmasi-judul">
          {title}
        </h2>
        <p className="konfirmasi-teks">{message}</p>
        <div className="aksi" style={{ justifyContent: "center", marginTop: "0.25rem" }}>
          <button type="button" className="btn btn-bahaya" disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function usePortalState(expectedRole: Role) {
  const router = useRouter();
  const [state, setState] = useState<ScopedAppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confetti, setConfetti] = useState(0);

  const reading = useRef(false);
  const writing = useRef(false);
  const unauthorized = useRef(false);
  const generation = useRef(0);
  const loadState = useCallback(async () => {
    if (reading.current || writing.current || unauthorized.current) return;
    reading.current = true;
    const current = generation.current;
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 401) {
        unauthorized.current = true;
        window.location.assign("/login");
        return;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error ?? `Server mengembalikan status ${res.status}.`);
      }
      const data = (await res.json()) as ScopedAppState;
      if (data.user.role !== expectedRole) {
        router.replace(
          data.user.role === "pembeli"
            ? "/pembeli"
            : data.user.role === "ketua"
              ? "/ketua"
              : data.user.role === "petani"
                ? "/petani"
                : "/juri",
        );
        return;
      }
      if (generation.current !== current) return;
      setState(data);
      setLoadError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat data terbaru dari server.";
      setLoadError(msg);
    } finally {
      reading.current = false;
      setLoading(false);
    }
  }, [expectedRole, router]);

  useEffect(() => {
    void loadState();
    const interval = setInterval(() => {
      void loadState();
    }, 5000);
    return () => clearInterval(interval);
  }, [loadState]);

  const act = useCallback(
    async (body: Record<string, unknown>, sukses: string, opsi?: { confetti?: boolean }) => {
      if (writing.current) return false;
      writing.current = true;
      generation.current++;
      setBusy(true);
      try {
        const res = await fetch("/api/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Aksi gagal.");
        const { _agentNote, ...rest } = data as ScopedAppState & { _agentNote?: string };
        setState(rest);
        setLoadError(null);
        setToast({ text: _agentNote || sukses });
        if (opsi?.confetti) setConfetti((c) => c + 1);
        return true;
      } catch (err) {
        setToast({ text: err instanceof Error ? err.message : "Aksi gagal.", error: true });
      } finally {
        writing.current = false;
        setBusy(false);
      }
    },
    [router],
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }, []);

  return { state, loading, loadError, busy, toast, setToast, confetti, act, logout, reload: loadState };
}
