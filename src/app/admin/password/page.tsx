import { redirect } from "next/navigation";
import { AdminPasswordChange } from "@/components/admin-password-change";
import { currentUser, isPlatformAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPasswordPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!isPlatformAdmin(user)) redirect("/admin/departments");
  return (
    <main className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-sm font-medium text-teal-700">Raccoon · Account security</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Administrator security</h1>
      </header>
      <AdminPasswordChange />
    </main>
  );
}
