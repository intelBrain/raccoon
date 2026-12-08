import { Card } from "@/components/ui";
import { RegisterForm } from "@/components/register-form";
import { postProjectReturn } from "@/lib/post-project-return";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; error?: string; redirectTo?: string }>;
}) {
  const q = await searchParams;
  const role = q.role === "employer" ? "employer" : "seeker";
  const composer = postProjectReturn(q.redirectTo);
  return (
    <div className="auth-page mx-auto max-w-lg">
      <Card className="auth-card">
        <h1 className="text-3xl font-semibold tracking-tight">Create your {role === "seeker" ? "talent" : "business"} account</h1>
        {q.error ? <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{q.error}</p> : null}
        <RegisterForm role={role} redirectTo={composer} />
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-500">
          {role === "seeker" ? (
            <a className="auth-switch-link" href={composer ? `/register?role=employer&redirectTo=${encodeURIComponent(composer)}` : "/register?role=employer"}>
              Hiring instead?
            </a>
          ) : (
            <a className="auth-switch-link" href={composer ? `/register?redirectTo=${encodeURIComponent(composer)}` : "/register"}>
              Looking for a job?
            </a>
          )}
        </p>
      </Card>
    </div>
  );
}
