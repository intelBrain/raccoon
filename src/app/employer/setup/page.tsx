import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { EmployerSetupForm } from "@/components/employer-setup-form";

export const metadata: Metadata = {
  title: "Set up your Raccoon business account",
  robots: { index: false, follow: false },
};

export default function EmployerSetupPage() {
  return (
    <div className="auth-page mx-auto max-w-md">
      <Card className="auth-card">
        <h1 className="text-3xl font-semibold tracking-tight">Set up your business account</h1>
        <p className="mt-2 text-sm text-slate-500">Choose a password. This link expires in 24 hours.</p>
        <EmployerSetupForm />
      </Card>
    </div>
  );
}
