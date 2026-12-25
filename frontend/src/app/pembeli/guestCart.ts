import { COMMODITY_KEYS } from "@/lib/types";
import type { ShoppingLine } from "./Belanja";
import groups from "./catalog.json";

const key = "panenselaras.guest.v1";

export function saveGuestCart(lines: ShoppingLine[]) {
  try {
    if (lines.length) sessionStorage.setItem(key, JSON.stringify(lines));
    else sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}

export function readGuestCart(): ShoppingLine[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(rows) || rows.length > (groups.length + 1) * COMMODITY_KEYS.length) return [];
    const seen = new Set<string>();
    const prices = new Map<string,number>();
    return rows.every(row => {
      const id = row.groupId + "/" + row.commodity;
      if (seen.has(id) || (row.groupId !== "" && !groups.some(g=>g.groupId===row.groupId)) ||
          !COMMODITY_KEYS.includes(row.commodity) || !Number.isFinite(row.totalKg) ||
          !Number.isFinite(row.pricePerKg) ||
          (prices.has(row.commodity) && prices.get(row.commodity)!==row.pricePerKg)) return false;
      prices.set(row.commodity,row.pricePerKg);
      seen.add(id);
      return true;
    }) ? rows : [];
  } catch { return []; }
}
