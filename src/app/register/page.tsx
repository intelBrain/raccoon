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
    <div className="auth-page mx-auto max-w-md">
      <Card className="auth-card">
        <p className="eyebrow-label">MAKE YOUR NEXT MOVE</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Create your {role} account</h1>
        <p className="mt-2 text-sm text-slate-500">
          {role === "seeker" ? "Meet teams looking for what you do best." : "Find the people who will move your team forward."}
        </p>
        {q.error ? <p className="mt-3 text-sm text-rose-300">{q.error}</p> : null}
        <RegisterForm role={role} />
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-500">
          {role === "seeker" ? (
            <a className="text-teal-300" href="/register?role=employer">
              Hiring instead?
            </a>
          ) : (
            <a className="text-teal-300" href="/register">
              Looking for a job?
            </a>
          )}
        </p>
      </Card>
    </div>
  );
}
