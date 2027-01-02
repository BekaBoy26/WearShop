"use client";

import { useActionState } from "react";
import { login } from "@/app/login/actions";
import type { AuthProblem } from "@/lib/auth";
import { useLanguage } from "./language";

const errors = { invalid: "loginInvalid", database: "loginNoDatabase", secret: "loginNoSecret" } as const;

export function LoginForm({ problem }: { problem: AuthProblem | null }) {
  const { t } = useLanguage();
  const [state, action, pending] = useActionState(login, { error: null, email: "" });
  const error = state.error ?? problem;
  return <form action={action} className="editor-form login-card">
    <h1>{t.loginTitle}</h1>
    <label>{t.email}<input name="email" type="email" autoComplete="username" required defaultValue={state.email} /></label>
    <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
    {error && <p className="form-error" role="alert">{t[errors[error]]}</p>}
    <button className="primary-link" type="submit" disabled={pending}>{pending ? t.signingIn : t.signIn}</button>
  </form>;
}
