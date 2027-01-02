import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authProblem, getAdmin } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "Вход", description: "Вход владельца магазина WearShop.", robots: { index: false, follow: false },
};

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  return <main id="main-content"><LoginForm problem={authProblem()} /></main>;
}
