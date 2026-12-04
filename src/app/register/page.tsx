import { Card } from "@/components/ui";
import { RegisterForm } from "@/components/register-form";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; error?: string }>;
}) {
  const q = await searchParams;
  const role = q.role === "employer" ? "employer" : "seeker";
  return (
    <div className="auth-page mx-auto max-w-lg">
      <Card className="auth-card">
        <p className="eyebrow-label">{role === "seeker" ? "JOB SEEKER" : "EMPLOYER"}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Create your {role} account</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {role === "seeker"
            ? "Your name, email, and password open the account. Identity is checked from the document you upload, and Paystack handles payment."
            : "Your name, work email, password, and company name open the hiring workspace. A company document verifies the account automatically."}
        </p>
        {q.error ? <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{q.error}</p> : null}
        <RegisterForm role={role} />
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-500">
          {role === "seeker" ? (
            <a className="auth-switch-link" href="/register?role=employer">
              Hiring instead?
            </a>
          ) : (
            <a className="auth-switch-link" href="/register">
              Looking for a job?
            </a>
          )}
        </p>
      </Card>
    </div>
  );
}
