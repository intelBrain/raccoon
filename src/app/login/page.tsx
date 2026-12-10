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

  const registerHref = composer ? `/register?role=employer&redirectTo=${encodeURIComponent(composer)}` : "/register";

  return (
    <div className="auth-page">
      <Card className="auth-card">
        <h1 className="auth-title">Sign in</h1>
        {composer ? <p className="auth-lead">Sign in to post the project.</p> : null}
        {q.created ? <p className="auth-note" role="status">Account ready.</p> : null}
        {q.error ? (
          <p role="alert" className="auth-alert">{q.error}</p>
        ) : null}
        {q.mfa ? (
          <form className="auth-fields" action="/api/auth/otp" method="post">
            <input type="hidden" name="userId" value={q.userId} />
            <input type="hidden" name="redirectTo" value={q.redirectTo ?? ""} />
            <Field name="code" label="One-time code" autoComplete="one-time-code" required />
            <Button type="submit">Verify</Button>
          </form>
        ) : (
          <form className="auth-fields" action="/api/auth/login" method="post">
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
        <p className="auth-aside">
          <a className="auth-switch-link" href={registerHref}>Create an account</a>
        </p>
      </Card>
    </div>
  );
}
