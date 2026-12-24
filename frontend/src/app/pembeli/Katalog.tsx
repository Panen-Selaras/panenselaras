"use client";

import { useState, useEffect } from "react";
import { GuestHeader } from "../components/PortalShared";
import { KatalogHP } from "../components/hp/Tamu";
import { useMobile } from "../components/Panen";
import Belanja, { type ShoppingLine } from "./Belanja";
import groups from "./catalog.json";
import { readGuestCart, saveGuestCart } from "./guestCart";

export default function Katalog() {
  const mobile = useMobile();
  const [tab, open] = useState<"kelompok" | "belanja">("kelompok");
  const [lines, setLines] = useState<ShoppingLine[]>([]);
  const [warning, warn] = useState(false);
  useEffect(() => { setLines(readGuestCart()); }, []);
  function change(rows: ShoppingLine[]) {
    setLines(rows);
    warn(!saveGuestCart(rows));
  }
  if (mobile) return <KatalogHP kelompok={groups} baris={lines} ubah={change} gagalSimpan={warning} />;
  return <div className="shell">
    <GuestHeader activeNav="katalog" />
    <main id="main-content" tabIndex={-1}>
      {warning && <p role="alert" className="ps-error">Penyimpanan browser tidak tersedia. Daftar tidak bisa dibawa saat masuk.</p>}
      <Belanja guest groups={groups} tab={tab} open={open} lines={lines} change={change}
        busy={false} address="" submit={async()=>false} />
    </main>
  </div>;
}
