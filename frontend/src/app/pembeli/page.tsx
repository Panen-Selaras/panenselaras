import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import PembeliPortal from "./PembeliPortal";

export const dynamic = "force-dynamic";

export default async function PembeliPage() {
  const { user } = await fetchAuthSession();
  if (!user) redirect("/");
  if (user.role !== "pembeli") redirect(roleHomePath(user.role));
  return <PembeliPortal />;
}
