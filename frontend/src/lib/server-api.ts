// Klien server-side Next.js untuk berkomunikasi dengan layanan Backend API terpisah.

import { cookies } from "next/headers";
import type { PublicUser, Role } from "./types";

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");

export interface GroupOption {
  id: string;
  name: string;
  village: string;
}

export function roleHomePath(role: Role): string {
  switch (role) {
    case "pembeli":
      return "/pembeli";
    case "ketua":
      return "/ketua";
    case "petani":
      return "/petani";
    case "juri":
      return "/juri";
  }
}

export async function fetchAuthSession(): Promise<{
  user: PublicUser | null;
  groups: GroupOption[];
}> {
  const jar = await cookies();
  const cookieHeader = jar
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");

  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
      method: "GET",
      headers: cookieHeader ? { cookie: cookieHeader } : {},
      cache: "no-store",
    });
    const data = (await res.json()) as { user?: PublicUser | null; groups?: GroupOption[] };
    return {
      user: res.ok ? (data.user ?? null) : null,
      groups: Array.isArray(data.groups) ? data.groups : [],
    };
  } catch {
    return { user: null, groups: [] };
  }
}
