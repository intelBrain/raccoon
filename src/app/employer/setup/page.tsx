import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { EmployerSetupForm } from "@/components/employer-setup-form";

export const metadata: Metadata = {
  title: "Set up your Raccoon employer account",
  robots: { index: false, follow: false },
};

export default function EmployerSetupPage() {
  return (
    <div className="auth-page mx-auto max-w-md">
      <Card className="auth-card">
        <p className="eyebrow-label">RACCOON EMPLOYER INVITE</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Set up your employer login</h1>
        <p className="mt-2 text-sm text-slate-500">
          Confirm the invitation and choose a password. This one-time link expires after 24 hours.
        </p>
        <EmployerSetupForm />
      </Card>
    </div>
  );
}
