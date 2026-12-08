"use client";

import { useState, type FormEvent } from "react";
import { Button, Field } from "@/components/ui";
import { PasswordField } from "@/components/password-field";

export function RegisterForm({ role, redirectTo = null }: { role: "seeker" | "employer"; redirectTo?: string | null }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const passwordsMatch = password === confirmPassword;

  function submit(event: FormEvent<HTMLFormElement>) {
    if (!passwordsMatch) {
      event.preventDefault();
    }
  }

  return (
    <form className="mt-6 space-y-4" action="/api/auth/register" method="post" onSubmit={submit}>
      <input type="hidden" name="role" value={role} />
      {redirectTo ? <input type="hidden" name="redirectTo" value={redirectTo} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="firstName" label="First name" autoComplete="given-name" placeholder="Racc" maxLength={80} required />
        <Field name="lastName" label="Last name" autoComplete="family-name" placeholder="oon" maxLength={80} required />
      </div>
      <Field name="email" label="Email" type="email" maxLength={254} autoComplete="email" placeholder="example@gmail.com" required />
      <PasswordField
        name="password"
        label="Password (12+ characters)"
        autoComplete="new-password"
        minLength={12}
        maxLength={1024}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <div>
        <PasswordField
          name="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        {confirmPassword && !passwordsMatch ? (
          <p className="mt-1 text-xs text-rose-600" role="alert">Passwords do not match.</p>
        ) : null}
      </div>
      {role === "employer" ? (
        <>
          <Field name="companyName" label="Company name" maxLength={160} required />
          <Field name="phone" label="Work phone (optional)" autoComplete="tel" maxLength={40} />
        </>
      ) : (
        <Field name="phone" label="Phone (optional)" autoComplete="tel" maxLength={40} />
      )}
      <Button type="submit" className="create-account-cta">Create {role === "employer" ? "business" : "talent"} account</Button>
    </form>
  );
}
