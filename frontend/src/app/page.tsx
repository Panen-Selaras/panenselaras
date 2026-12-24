import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import PembeliPortal from "./pembeli/PembeliPortal";
import Katalog from "./pembeli/Katalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { user } = await fetchAuthSession();
  if (!user) return <Katalog />;
  if (user.role !== "pembeli") redirect(roleHomePath(user.role));
  return <PembeliPortal initialTab="kelompok" />;
}
