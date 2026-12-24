import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import PetaniPortal from "./PetaniPortal";

export const dynamic = "force-dynamic";

export default async function PetaniPage() {
  const { user } = await fetchAuthSession();
  if (!user) redirect("/login");
  if (user.role !== "petani") redirect(roleHomePath(user.role));
  return <PetaniPortal />;
}
