"use client";

// Data portal: ambil dari server, segarkan tiap 5 detik, dan kirim aksi satu per satu.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DeliveryStatus, Role, ScopedAppState } from "@/lib/types";

export const LOCATION_PRESETS = [
  { label: "Magelang Tengah", lat: -7.562, lng: 110.274, address: "Jl. Pemuda No. 45, Magelang Tengah" },
  { label: "Mertoyudan (Utara)", lat: -7.521, lng: 110.232, address: "Mertoyudan, Kab. Magelang" },
  { label: "Muntilan (Selatan)", lat: -7.596, lng: 110.285, address: "Muntilan, Kab. Magelang" },
  { label: "Desa Sukamaju (Barat)", lat: -7.542, lng: 110.244, address: "Desa Sukamaju" },
  { label: "Desa Tamanagung (Selatan)", lat: -7.598, lng: 110.278, address: "Desa Tamanagung, Muntilan" },
];

export const TAHAP_KIRIM: [DeliveryStatus, string][] = [
  ["disiapkan", "Panen disiapkan"],
  ["dijemput", "Dijemput di desa"],
  ["dalam-perjalanan", "Dalam perjalanan"],
  ["diterima", "Diterima catering"],
];

export function teksBersih(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/ di Gerbang \d/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function usePortalState(expectedRole: Role) {
  const router = useRouter();
  const [state, setState] = useState<ScopedAppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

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
    async (body: Record<string, unknown>, sukses: string) => {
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

  return { state, loading, loadError, busy, toast, setToast, act, logout, reload: loadState };
}
