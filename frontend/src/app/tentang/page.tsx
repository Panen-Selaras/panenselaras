import { fetchAuthSession } from "@/lib/server-api";
import { Tentang } from "../components/mudah/Tamu";

export const dynamic = "force-dynamic";

export default async function TentangPage() {
  const { user } = await fetchAuthSession();
  return <Tentang peran={user?.role} />;
}
