import { redirect } from "next/navigation";
import Script from "next/script";
import { Field, Card, Button } from "@/components/ui";
import { PasswordField } from "@/components/password-field";
import { currentUser } from "@/lib/auth";
import { isDepartmentId } from "@/lib/department-types";
import { postProjectReturn } from "@/lib/post-project-return";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; mfa?: string; userId?: string; redirectTo?: string; created?: string }>;
}) {
  const q = await searchParams;
  const composer = postProjectReturn(q.redirectTo);
  const user = await currentUser();
  if (user) {
    if (user.role === "employer" && composer) redirect(composer);
    const destination =
      user.role === "admin"
        ? user.department && isDepartmentId(user.department)
          ? `/admin/departments/${user.department}`
          : "/admin"
        : user.role === "employer"
          ? "/employer"
          : "/seeker";
    redirect(destination);
  }

  return (
    <div className="auth-page mx-auto max-w-md">
      <Card className="auth-card">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        {composer ? <p className="mt-2 text-sm text-slate-500">Sign in to post the project.</p> : null}
        {q.created === "employer" ? (
          <p className="mt-3 text-sm text-emerald-700">Account ready. Sign in with your invited email.</p>
        ) : q.created ? (
          <p className="mt-3 text-sm text-emerald-700">Account ready. Sign in with the password you created.</p>
        ) : null}
        {q.error ? (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-6 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
            {q.error}
          </p>
        ) : null}
        {q.mfa ? (
          <form className="mt-6 space-y-4" action="/api/auth/otp" method="post">
            <input type="hidden" name="userId" value={q.userId} />
            <input type="hidden" name="redirectTo" value={q.redirectTo ?? ""} />
            <Field name="code" label="One-time code" autoComplete="one-time-code" required />
            <Button type="submit">Verify</Button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" action="/api/auth/login" method="post">
            <input type="hidden" name="redirectTo" value={q.redirectTo ?? ""} />
            <Field name="email" label="Email" type="email" autoComplete="username" required />
            <PasswordField />
            {process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY ? (
              <>
                <Script src="https://www.google.com/recaptcha/api.js" async defer />
                <div className="g-recaptcha" data-sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY} />
              </>
            ) : null}
            <Button type="submit">Continue</Button>
          </form>
        )}
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-500">
          <a className="auth-switch-link" href={composer ? `/register?role=employer&redirectTo=${encodeURIComponent(composer)}` : "/register"}>Create an account</a>
        </p>
      </Card>
    </div>
  );
}
