"use client";

// Kerangka semua portal: menu, pesan hasil aksi, lembar konfirmasi, pemberitahuan, dan profil.

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ScopedAppState } from "@/lib/types";
import { teksBersih } from "../portal";
import { Galat, Ikon, Kepala, KotakIkon, Tombol, type Portal } from "./Dasar";
import { WAJAH, type NamaIkon } from "./gambar";

const KUNCI_MENU = "ps-menu-tutup";
export interface Menu {
  nama: string;
  ikon: NamaIkon;
  aktif: boolean;
  aksi: () => void;
}

export const salam = () => {
  const jam = new Date(Date.now() + 7 * 3600000).getUTCHours();
  return jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
};
export const namaOrang = (nama: string) => nama.replace(/\s*\(.*\)$/, "");

/** Lingkaran berisi huruf depan, tanpa sapaan. */
export const Inisial = ({ nama, s = 46 }: { nama: string; s?: number }) => (
  <span className="md-inisial" style={{ width: s, height: s, fontSize: s * 0.42 }} aria-hidden="true">
    {(nama.replace(/^(Pak|Bu)\s+/i, "")[0] ?? "?").toUpperCase()}
  </span>
);
export function Wajah({ nama, s = 48 }: { nama: string; s?: number }) {
  const jenis = /^bu\s/i.test(nama) ? "bu" : /^pak\s/i.test(nama) ? "pak" : null;
  if (!jenis) return <Inisial nama={nama} s={s} />;
  const [latar, isi] = WAJAH[jenis];
  return <svg width={s} height={s} viewBox="0 0 64 64" aria-hidden="true" style={{ background: latar, borderRadius: "50%" }} dangerouslySetInnerHTML={{ __html: isi }} />;
}

export function Salam({ gambar, nama, kabar }: { gambar: ReactNode; nama: string; kabar: () => void }) {
  return (
    <header className="md-salam">
      {gambar}
      <div>
        <p>{salam()}</p>
        <h1>{nama}</h1>
      </div>
      <button type="button" className="md-bulat" aria-label="Pemberitahuan" onClick={kabar}>
        <Ikon nama="lonceng" tebal={2} />
      </button>
    </header>
  );
}

function Pesan({ portal }: { portal: Portal }) {
  const { toast, setToast, loadError } = portal;
  useEffect(() => {
    if (!toast || toast.error) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast, setToast]);
  return (
    <div className="md-pesan" aria-live="polite">
      {toast ? (
        <div className={toast.error ? "salah" : ""} role={toast.error ? "alert" : undefined}>
          <Ikon nama={toast.error ? "tanya" : "cek"} tebal={2.6} />
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>Tutup</button>
        </div>
      ) : loadError ? (
        <div className="salah">
          <Ikon nama="tanya" />
          <span>Data belum bisa diperbarui. Periksa internet Anda.</span>
        </div>
      ) : null}
    </div>
  );
}

export function Bingkai({ portal, menu, penuh, children }: { portal: Portal; menu: Menu[]; penuh?: boolean; children: ReactNode }) {
  const [tutup, setTutup] = useState(false);
  useEffect(() => setTutup(localStorage.getItem(KUNCI_MENU) === "1"), []);
  return (
    <div className={`md${tutup ? " tutup" : ""}${penuh ? " penuh" : ""}`}>
      <button
        type="button"
        className="md-hamburger"
        aria-expanded={!tutup}
        aria-controls="md-menu"
        aria-label={tutup ? "Tampilkan menu" : "Sembunyikan menu"}
        onClick={() => {
          setTutup(!tutup);
          localStorage.setItem(KUNCI_MENU, tutup ? "0" : "1");
        }}
      >
        <Ikon nama="menu" s={28} tebal={2.4} />
      </button>
      <nav id="md-menu" className="md-menu" aria-label="Menu utama">
        <strong>PanenSelaras</strong>
        {menu.map((m) => (
          <button key={m.nama} type="button" aria-current={m.aktif ? "page" : undefined} onClick={() => {
              portal.setToast(null);
              m.aksi();
            }}>
            <span>
              <Ikon nama={m.ikon} s={26} tebal={2} />
            </span>
            {m.nama}
          </button>
        ))}
      </nav>
      <Pesan portal={portal} />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

/** Lembar di atas layar: dari bawah di HP, di tengah pada desktop. */
export function Lembar({ judul, tutup, portal, children }: { judul: string; tutup: () => void; portal?: Portal; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const bersih = portal?.setToast;
  useEffect(() => {
    bersih?.(null);
    ref.current?.showModal();
  }, [bersih]);
  return (
    <dialog
      ref={ref}
      className="md-lembar"
      aria-label={judul}
      onCancel={(e) => {
        e.preventDefault();
        if (!portal?.busy) tutup();
      }}
      onClick={(e) => e.target === ref.current && !portal?.busy && tutup()}
    >
      <div className="md-tumpuk">
        <h1>{judul}</h1>
        {children}
        {portal?.toast?.error && <Galat>{portal.toast.text}</Galat>}
      </div>
    </dialog>
  );
}

export function Kabar({ state, kembali }: { state: ScopedAppState; kembali: () => void }) {
  // Jadwal tanam tidak punya layar lagi, jadi kabarnya tidak ditampilkan.
  const isi = state.notifications.filter((n) => !/PS-JDW-/.test(n.text)).sort((a, b) => b.id - a.id).slice(0, 30);
  return (
    <div className="md-sempit">
      <Kepala judul="Pemberitahuan" kembali={kembali} />
      <div className="md-tumpuk">
        {isi.length === 0 && <p className="md-ket">Belum ada pemberitahuan.</p>}
        {isi.map((n) => (
          <section key={n.id} className="md-kartu">
            {teksBersih(n.text)}
            <p className="md-ket">{new Date(n.time).toLocaleString("id-ID", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export function Profil({ portal, state, gambar, nama, peran, children }: { portal: Portal; state: ScopedAppState; gambar: ReactNode; nama: string; peran: string; children?: ReactNode }) {
  const [yakin, setYakin] = useState(false);
  return (
    <div className="md-sempit">
      <Kepala judul="Profil" />
      <div className="md-tumpuk">
        <section className="md-ajak md-orang">
          {gambar}
          <div>
            <h2>{nama}</h2>
            <p>{peran}</p>
            <p>{state.user.email}</p>
          </div>
        </section>
        {children}
        <Link href="/tentang" className="md-baris">
          <KotakIkon nama="tanya" />
          <span>
            <b>Cara kerja PanenSelaras</b>
            <small>Panduan langkah demi langkah</small>
          </span>
          <Ikon nama="kanan" />
        </Link>
        <Tombol gaya="merah" onClick={() => setYakin(true)}>
          <Ikon nama="keluar" /> Keluar dari akun
        </Tombol>
      </div>
      {yakin && (
        <Lembar judul="Keluar dari akun ini?" tutup={() => setYakin(false)}>
          <Tombol gaya="merah" onClick={() => void portal.logout()}>Ya, keluar</Tombol>
          <Tombol onClick={() => setYakin(false)}>Tidak jadi</Tombol>
        </Lembar>
      )}
    </div>
  );
}

/** Layar sebelum data siap: memuat, atau gagal dengan tombol coba lagi. */
export function Tunggu({ portal }: { portal: Portal }) {
  return (
    <div className="md penuh">
      <main id="main-content" tabIndex={-1} className="md-tunggu">
        {portal.loading ? (
          <p role="status">Sebentar, data sedang dimuat…</p>
        ) : (
          <div className="md-tumpuk">
            <h1>Data belum bisa dimuat</h1>
            <p>{portal.loadError ?? "Akun ini belum punya data. Coba masuk kembali."}</p>
            <Tombol gaya="hijau" onClick={() => void portal.reload()}>Coba lagi</Tombol>
            <Tombol onClick={() => void portal.logout()}>Masuk dengan akun lain</Tombol>
          </div>
        )}
      </main>
    </div>
  );
}
