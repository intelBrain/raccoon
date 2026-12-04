import { redirect } from "next/navigation";
import { AdminPasswordChange } from "@/components/admin-password-change";
import { currentUser, isPlatformAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPasswordPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!isPlatformAdmin(user)) redirect("/admin/departments");
  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Account security</h1>
        <p>Update the platform administrator password. Other sessions are signed out.</p>
      </header>
      <AdminPasswordChange />
    </div>
  );
}
