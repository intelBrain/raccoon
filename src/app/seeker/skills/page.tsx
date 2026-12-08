import Link from "next/link";
import { redirect } from "next/navigation";
import { SkillPicker } from "@/components/skill-picker";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { parseJson } from "@/lib/json";
import { SKILL_CATALOG_SIZE } from "@/lib/skill-catalog";

export const dynamic = "force-dynamic";

export default async function ChooseSkillsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "seeker") redirect(isPlatformAdmin(user) ? "/admin" : "/employer");
  const selected = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  const error = query.error === "limit"
    ? "Choose at most 20 skills."
    : query.error === "empty"
      ? "Choose at least one skill."
      : query.error === "invalid" || query.error === "origin"
        ? "Choose skills from the list."
        : "";

  return (
    <div className="auth-page mx-auto grid max-w-3xl gap-4">
      <header>
        <p className="text-sm text-slate-500">Your profile</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Choose your skills</h1>
        <p className="mt-2 text-sm text-slate-600">Pick up to 20 from {SKILL_CATALOG_SIZE.toLocaleString()} skills. They appear in your bio for businesses and match you to roles and projects.</p>
      </header>
      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
      <SkillPicker selected={selected} />
      {selected.length ? <p className="text-sm"><Link className="quiet-link" href="/seeker">Back to your work</Link></p> : null}
    </div>
  );
}
