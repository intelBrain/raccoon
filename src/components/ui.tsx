import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";

export function Logo() {
  return (
    <a href="/" className="brand-logo" aria-label="Raccoon home">
      <span className="brand-logo-slot">
        <Image
          src="/raccoon-logo.png"
          alt=""
          width={881}
          height={245}
          priority
          className="brand-logo-image brand-logo-on-light"
        />
        <Image
          src="/raccoon-logo-on-dark.png"
          alt=""
          width={881}
          height={245}
          className="brand-logo-image brand-logo-on-dark"
        />
      </span>
    </a>
  );
}

export function Button({
  href,
  children,
  variant = "primary",
  type = "button",
  className = "",
}: {
  href?: string;
  children: ReactNode;
  variant?: "primary" | "ghost" | "danger";
  type?: "button" | "submit";
  className?: string;
}) {
  const cls =
    variant === "primary"
      ? "button-primary"
      : variant === "danger"
        ? "bg-rose-500 text-white hover:bg-rose-400"
        : "button-ghost";
  const classes = `inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${cls} ${className}`;
  if (href) return <Link className={classes} href={href}>{children}</Link>;
  return (
    <button className={classes} type={type}>
      {children}
    </button>
  );
}

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={`surface-card rounded-2xl p-5 ${className}`}>{children}</div>;
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-medium text-teal-800">{children}</span>
  );
}

export function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  textarea,
  minLength,
  maxLength,
  min,
  step,
  autoComplete,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
  textarea?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  step?: number;
  autoComplete?: string;
  placeholder?: string;
}) {
  const inputClass =
    "theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2 text-sm outline-none";
  return (
    <label className="block text-sm">
      <span className="text-[var(--secondary)]">{label}</span>
      {textarea ? (
        <textarea name={name} required={required} defaultValue={defaultValue} rows={5} minLength={minLength} maxLength={maxLength} autoComplete={autoComplete} placeholder={placeholder} className={inputClass} />
      ) : (
        <input name={name} type={type} required={required} defaultValue={defaultValue} minLength={minLength} maxLength={maxLength} min={min} step={step} autoComplete={autoComplete} placeholder={placeholder} className={inputClass} />
      )}
    </label>
  );
}
