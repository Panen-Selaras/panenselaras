import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import JuriPortal from "./JuriPortal";

export const dynamic = "force-dynamic";

export default async function JuriPage() {
  const { user } = await fetchAuthSession();
  if (!user) redirect("/login");
  if (user.role !== "juri") redirect(roleHomePath(user.role));
  return <JuriPortal />;
}
