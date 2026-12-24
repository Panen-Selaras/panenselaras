import { redirect } from "next/navigation";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import LoginForm from "./LoginForm";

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
  const initialMode = params?.mode === "register" ? "register" : "login";
  return <LoginForm groups={groups} initialMode={initialMode} />;
}
