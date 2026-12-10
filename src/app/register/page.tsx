import { Card } from "@/components/ui";
import { RegisterForm } from "@/components/register-form";
import { postProjectReturn } from "@/lib/post-project-return";

function accountHref(role: "seeker" | "employer", redirectTo: string | null) {
  const params = new URLSearchParams();
  if (role === "employer") params.set("role", "employer");
  if (redirectTo) params.set("redirectTo", redirectTo);
  const query = params.toString();
  return query ? `/register?${query}` : "/register";
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; error?: string; redirectTo?: string }>;
}) {
  const q = await searchParams;
  const role = q.role === "employer" ? "employer" : "seeker";
  const composer = postProjectReturn(q.redirectTo);
  const loginHref = composer ? `/login?redirectTo=${encodeURIComponent(composer)}` : "/login";

  return (
    <div className="auth-page">
      <Card className="auth-card auth-card-wide">
        <a href="/" className="auth-mark" aria-label="Raccoon. A Future You Love">
          <img className="brand-logo-on-light" src="/raccoon-logo.webp?v=2" alt="" width={309} height={51} decoding="async" />
          <img className="brand-logo-on-dark" src="/raccoon-logo-on-dark.webp?v=2" alt="" width={309} height={51} decoding="async" />
        </a>
        <h1 className="auth-title">Create account</h1>
        <nav className="auth-roles" aria-label="Account type">
          <a href={accountHref("seeker", composer)} aria-current={role === "seeker" ? "page" : undefined}>Talent</a>
          <a href={accountHref("employer", composer)} aria-current={role === "employer" ? "page" : undefined}>Business</a>
        </nav>
        {q.error ? <p role="alert" className="auth-alert">{q.error}</p> : null}
        <RegisterForm role={role} redirectTo={composer} />
        <p className="auth-aside">
          <a className="auth-switch-link" href={loginHref}>Sign in</a>
        </p>
      </Card>
    </div>
  );
}
