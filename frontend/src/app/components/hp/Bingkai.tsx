"use client";

// Bingkai layar HP: akun di atas, menu di bawah, dan kabar hasil kiriman.

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { PublicUser, ScopedAppState } from "@/lib/types";
import { Ikon, type NamaIkon } from "../Panen";
import { Confetti, ROLE_HOME, ROLE_SHORT } from "../PortalShared";
import type { Portal } from "./Dasar";

export interface MenuHP<T extends string> {
  key: T;
  nama: string;
  ikon: NamaIkon;
  jumlah?: number;
}

function useTutup(buka: boolean, tutup: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!buka) return;
    const klik = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && tutup();
    const tombol = (e: KeyboardEvent) => e.key === "Escape" && tutup();
    document.addEventListener("mousedown", klik);
    document.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("mousedown", klik);
      document.removeEventListener("keydown", tombol);
    };
  });
  return ref;
}

function MenuAkun({ state, portal, tambahan }: { state: ScopedAppState; portal: Portal; tambahan?: { nama: string; aksi: () => void } }) {
  const [buka, setBuka] = useState(false);
  const ref = useTutup(buka, () => setBuka(false));
  const pilih = (aksi: () => void) => () => {
    setBuka(false);
    aksi();
  };
  return (
    <div className="hp-akun" ref={ref}>
      <button type="button" aria-expanded={buka} aria-label={`Menu akun ${state.user.name}`} onClick={() => setBuka((v) => !v)}>
        <Ikon nama="akun" />
      </button>
      {buka && (
        <div className="hp-akun-menu">
          <p>
            <b>{state.user.name}</b>
            {ROLE_SHORT[state.user.role]}
            {state.user.groupLabel ? `, ${state.user.groupLabel}` : ""}
          </p>
          <button type="button" disabled={portal.busy} onClick={pilih(() => void portal.reload())}>
            Segarkan data
          </button>
          {tambahan && (
            <button type="button" disabled={portal.busy} onClick={pilih(tambahan.aksi)}>
              {tambahan.nama}
            </button>
          )}
          <Link href="/tentang">Cara kerja</Link>
          <Link href="/login">Ganti akun</Link>
          <button type="button" onClick={pilih(() => void portal.logout())}>
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}

function Kabar({ portal }: { portal: Portal }) {
  const { toast, setToast } = portal;
  useEffect(() => {
    if (!toast || toast.error) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast, setToast]);
  return (
    <div className="hp-kabar-wadah" aria-live="assertive">
      {toast && (
        <div className={`hp-kabar${toast.error ? " gagal" : ""}`}>
          <span>
            {toast.error && <b>Belum terkirim. </b>}
            {toast.text}
          </span>
          <button type="button" onClick={() => setToast(null)}>
            Tutup
          </button>
        </div>
      )}
    </div>
  );
}

export function Bingkai<T extends string>({
  portal,
  state,
  menu,
  aktif,
  pindah,
  tambahan,
  children,
}: {
  portal: Portal;
  state: ScopedAppState;
  menu: MenuHP<T>[];
  aktif: T;
  pindah: (key: T) => void;
  tambahan?: { nama: string; aksi: () => void };
  children: ReactNode;
}) {
  const [lain, setLain] = useState(false);
  const refLain = useTutup(lain, () => setLain(false));
  // Paling banyak empat tombol; sisanya masuk "Lainnya".
  const utama = menu.length > 4 ? menu.slice(0, 3) : menu;
  const sisa = menu.slice(utama.length);
  const buka = (key: T) => {
    setLain(false);
    pindah(key);
    window.scrollTo({ top: 0 });
  };
  const tombol = (m: MenuHP<T>) => (
    <button key={m.key} type="button" id={`tab-${m.key}`} aria-current={aktif === m.key ? "page" : undefined} onClick={() => buka(m.key)}>
      <Ikon nama={m.ikon} />
      {m.nama}
      {m.jumlah ? (
        <span className="hp-jumlah">
          {m.jumlah}
          <span className="hp-baca"> perlu dijawab</span>
        </span>
      ) : null}
    </button>
  );
  return (
    <div className="hp">
      <header className="hp-atas">
        <Link href="/">PanenSelaras</Link>
        <MenuAkun state={state} portal={portal} tambahan={tambahan} />
      </header>
      <Kabar portal={portal} />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Confetti putaran={portal.confetti} />
      <nav className="hp-menu" aria-label="Menu utama" ref={refLain}>
        {utama.map(tombol)}
        {sisa.length > 0 && (
          <button
            type="button"
            id="tab-lainnya"
            aria-expanded={lain}
            aria-current={sisa.some((m) => m.key === aktif) ? "page" : undefined}
            onClick={() => setLain((v) => !v)}
          >
            <Ikon nama="lainnya" />
            Lainnya
          </button>
        )}
        {lain && <div className="hp-menu-lain">{sisa.map(tombol)}</div>}
      </nav>
    </div>
  );
}

export function BingkaiTamu({
  aktif,
  user,
  children,
}: {
  aktif: "katalog" | "tentang" | "masuk" | "daftar";
  user?: PublicUser | null;
  children: ReactNode;
}) {
  const menu: [string, string, string, NamaIkon][] = [
    ["katalog", "/", "Katalog", "belanja"],
    ["tentang", "/tentang", "Cara kerja", "info"],
    ...(user
      ? ([["portal", ROLE_HOME[user.role], "Portal saya", "pesanan"], ["masuk", "/login", "Ganti akun", "akun"]] as [string, string, string, NamaIkon][])
      : ([["masuk", "/login", "Masuk", "akun"], ["daftar", "/login?mode=register", "Daftar", "anggota"]] as [string, string, string, NamaIkon][])),
  ];
  return (
    <div className="hp">
      <header className="hp-atas">
        <Link href="/">PanenSelaras</Link>
      </header>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <nav className="hp-menu" aria-label="Menu utama">
        {menu.map(([key, href, nama, ikon]) => (
          <Link key={key} href={href} aria-current={aktif === key ? "page" : undefined}>
            <Ikon nama={ikon} />
            {nama}
          </Link>
        ))}
      </nav>
    </div>
  );
}
