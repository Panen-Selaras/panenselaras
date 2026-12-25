import { COMMODITY_KEYS, type Commodity } from "@/lib/types";

/** Satu sayur di daftar belanja. */
export interface Belanjaan {
  commodity: Commodity;
  totalKg: number;
  pricePerKg: number;
}
const key = "panenselaras.guest.v2";

export function saveGuestCart(lines: Belanjaan[]) {
  try {
    if (lines.length) sessionStorage.setItem(key, JSON.stringify(lines));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function readGuestCart(): Belanjaan[] {
  try {
    const rows: unknown = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(rows)) return [];
    const sah = rows.every((r) => COMMODITY_KEYS.includes(r?.commodity) && Number.isSafeInteger(r.totalKg) && r.totalKg > 0 && Number.isSafeInteger(r.pricePerKg));
    return sah && new Set(rows.map((r) => r.commodity)).size === rows.length ? rows : [];
  } catch {
    return [];
  }
}
