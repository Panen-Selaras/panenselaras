import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import { Daftar, Masuk } from "../components/mudah/Masuk";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ user, groups }, params] = await Promise.all([fetchAuthSession(), searchParams]);
  if (user) {
    redirect(roleHomePath(user.role));
  }
  return params?.mode === "register" ? <Daftar kelompok={groups} /> : <Masuk />;
}
