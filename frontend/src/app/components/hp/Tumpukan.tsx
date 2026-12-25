"use client";

// Layar Jawab: satu kartu sekali tampil, lalu layar "Selesai semua".

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { berlaku, kunciDraf, susunKartu, type Kartu } from "@/lib/kartu";
import type { ScopedAppState } from "@/lib/types";
import { Rangka, Tombol, type Portal } from "./Dasar";
import { KartuJawab } from "./KartuJawab";

export function Tumpukan({
  portal,
  state,
  fokus,
  rincian,
  selesai,
}: {
  portal: Portal;
  state: ScopedAppState;
  /** Kartu yang diminta dari layar lain, misalnya dari rincian pesanan. */
  fokus?: string;
  rincian: (k: Kartu, tutup: () => void) => ReactNode;
  /** Isi saat tidak ada yang perlu dijawab. */
  selesai: ReactNode;
}) {
  const { act, busy } = portal;
  const kartu = useMemo(() => susunKartu(state), [state]);
  const [tunda, setTunda] = useState<string[]>([]);
  const [buka, setBuka] = useState<Kartu | null>(() => kartu.find((k) => k.id === fokus) ?? kartu[0] ?? null);
  const [mengirim, setMengirim] = useState(false);
  const [lihat, setLihat] = useState(false);
  const [terkirim, setTerkirim] = useState<string[]>([]);

  // Yang ditunda menunggu di belakang sampai diminta lagi.
  const ditunda = kartu.filter((k) => tunda.includes(k.id));
  const siap = kartu.filter((k) => !tunda.includes(k.id));
  const antre = [...siap, ...ditunda];
  const berikut = siap[0];
  useEffect(() => {
    // Kartu di layar tidak pernah diganti; kartu baru hanya masuk saat layar kosong.
    if (!buka && berikut) setBuka(berikut);
  }, [buka, berikut]);

  if (!buka) {
    return (
      <section className="hp-beres">
        <h1>{ditunda.length ? "Sisanya nanti" : "Selesai semua"}</h1>
        {ditunda.length > 0 && (
          <Tombol
            utama
            onClick={() => {
              setTunda([]);
              setBuka(ditunda[0]);
            }}
          >
            Jawab {ditunda.length} yang ditunda
          </Tombol>
        )}
        {terkirim.length > 0 && (
          <ul className="hp-terkirim" aria-label="Baru saja dikirim">
            {terkirim.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        )}
        {selesai}
      </section>
    );
  }

  const urutan: [number, number] = [Math.max(1, antre.findIndex((k) => k.id === buka.id) + 1), Math.max(1, antre.length)];
  if (!berlaku(buka, kartu) && !mengirim) {
    const baru = kartu.find((k) => k.id === buka.id);
    return (
      <Rangka
        tanya={baru ? "Isinya berubah" : "Tidak perlu dijawab lagi"}
        konteks={buka.tanya}
        bahan={buka.bahan}
        tombol={
          <Tombol utama onClick={() => { setLihat(false); setBuka(baru ?? null); portal.setToast(null); }}>
            {baru ? "Lihat yang baru" : "Lanjut"}
          </Tombol>
        }
      >
        <p>
          {baru
            ? "Jumlah atau harganya baru saja diperbarui. Periksa lagi sebelum menjawab."
            : "Waktunya habis atau pesanannya sudah berubah. Jawaban Anda belum terkirim."}
        </p>
      </Rangka>
    );
  }

  async function kirim(...isi: Parameters<typeof act>) {
    setMengirim(true);
    const ok = await act(...isi);
    setMengirim(false);
    if (!ok) return;
    setTerkirim((t) => [isi[1], ...t].slice(0, 5));
    setBuka(null);
    window.scrollTo({ top: 0 });
  }

  return (
    <>
      <div hidden={lihat}>
        <KartuJawab
          key={kunciDraf(buka)}
          kartu={buka}
          posisi={urutan}
          busy={busy || mengirim}
          kirim={(...isi) => void kirim(...isi)}
          rincian={() => setLihat(true)}
          nanti={() => {
              setTunda((t) => [...t.filter((id) => id !== buka.id), buka.id]);
              setBuka(null);
              window.scrollTo({ top: 0 });
            }}
        />
      </div>
      {lihat && rincian(buka, () => setLihat(false))}
    </>
  );
}
