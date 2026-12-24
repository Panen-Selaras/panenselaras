import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import KetuaPortal from "./KetuaPortal";

export const dynamic = "force-dynamic";

export default async function KetuaPage() {
  const { user } = await fetchAuthSession();
  if (!user) redirect("/login");
  if (user.role !== "ketua") redirect(roleHomePath(user.role));
  return <KetuaPortal />;
}
