import { COMMODITIES, COMMODITY_KEYS, type AgentLog } from "@/lib/types";

/** Catatan agen dalam bahasa sehari-hari. */
export function auditDisplay(log: AgentLog) {
  const tool = log.tool.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  if (log.tool !== "jejak_agen") return { ...log, tool };
  const input = log.input.startsWith("Gemini /") ? "Perencanaan otomatis" : "Perhitungan lokal";
  const output = log.output
    .replace(/^cek_stoc?k\b/, "Cek stok kelompok terdekat")
    .replace(/^cari_cadangan\b/, "Cek stok gabungan")
    .replace(/^ajukan_draf\b/, "Usulan pembagian")
    .replace(/, kurang 0 kg\b/g, " (cukup)");
  return {
    ...log,
    tool: "Langkah pengadaan",
    input,
    output: COMMODITY_KEYS.reduce(
      (text, key) => text.replaceAll(key + " tersedia", COMMODITIES[key].label + " tersedia"),
      output,
    ),
  };
}
