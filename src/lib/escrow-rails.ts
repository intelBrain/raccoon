export const ESCROW_RAILS = ["skrill", "paypal", "mpesa", "bank"] as const;

export type EscrowRail = (typeof ESCROW_RAILS)[number];

export type EscrowDestination = {
  rail: EscrowRail;
  email?: string;
  phone?: string;
  accountName?: string;
  bankName?: string;
  accountNumber?: string;
  branch?: string;
};

const RAIL_LABELS: Record<EscrowRail, string> = {
  skrill: "Skrill",
  paypal: "PayPal",
  mpesa: "M-Pesa",
  bank: "Bank account",
};

export function isEscrowRail(value: unknown): value is EscrowRail {
  return typeof value === "string" && (ESCROW_RAILS as readonly string[]).includes(value);
}

export function escrowRailLabel(value: unknown) {
  return isEscrowRail(value) ? RAIL_LABELS[value] : null;
}

export function parseEscrowDestination(railValue: unknown, fields: {
  email?: unknown;
  phone?: unknown;
  accountName?: unknown;
  bankName?: unknown;
  accountNumber?: unknown;
  branch?: unknown;
}): EscrowDestination {
  if (!isEscrowRail(railValue)) throw new Error("Choose Skrill, PayPal, M-Pesa, or a bank account.");
  if (railValue === "skrill" || railValue === "paypal") {
    const email = cleanEmail(fields.email);
    if (!email) throw new Error(railValue === "skrill" ? "Enter the Skrill email." : "Enter the PayPal email.");
    return { rail: railValue, email };
  }
  if (railValue === "mpesa") {
    const phone = normalizeEscrowPhone(fields.phone);
    if (!phone) throw new Error("Enter an M-Pesa number starting with 07.");
    return { rail: "mpesa", phone };
  }
  const accountName = cleanText(fields.accountName, 2, 80);
  const bankName = cleanText(fields.bankName, 2, 80);
  const accountNumber = cleanAccountNumber(fields.accountNumber);
  const branch = cleanText(fields.branch, 2, 80);
  if (!accountName || !bankName || !accountNumber) {
    throw new Error("Enter the account name, bank, and account number.");
  }
  return { rail: "bank", accountName, bankName, accountNumber, ...(branch ? { branch } : {}) };
}

export function destinationFromRecord(source: { get(name: string): unknown }, prefix = "") {
  return parseEscrowDestination(source.get(fieldName(prefix, "method")), {
    email: source.get(fieldName(prefix, "email")),
    phone: source.get(fieldName(prefix, "phone")),
    accountName: source.get(fieldName(prefix, "accountName")),
    bankName: source.get(fieldName(prefix, "bankName")),
    accountNumber: source.get(fieldName(prefix, "accountNumber")),
    branch: source.get(fieldName(prefix, "branch")),
  });
}

export function destinationLabel(destination: EscrowDestination) {
  if (destination.rail === "skrill" || destination.rail === "paypal") {
    return `${RAIL_LABELS[destination.rail]} · ${destination.email ?? ""}`.trim();
  }
  if (destination.rail === "mpesa") return `M-Pesa · ${formatPhone(destination.phone ?? "")}`;
  const branch = destination.branch ? ` · ${destination.branch}` : "";
  return `Bank account · ${destination.bankName} · ${destination.accountName} · ${destination.accountNumber}${branch}`;
}

export function readEscrowMoney(attributesJson: string | null | undefined) {
  const empty = { send: null as EscrowDestination | null, receive: null as EscrowDestination | null };
  if (!attributesJson) return empty;
  try {
    const parsed = JSON.parse(attributesJson) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    const money = (parsed as { escrowMoney?: unknown }).escrowMoney;
    if (!money || typeof money !== "object" || Array.isArray(money)) return empty;
    const record = money as { send?: unknown; receive?: unknown };
    return { send: storedDestination(record.send), receive: storedDestination(record.receive) };
  } catch {
    return empty;
  }
}

export function withEscrowMoney(attributesJson: string | null | undefined, patch: { send?: EscrowDestination; receive?: EscrowDestination }) {
  let current: Record<string, unknown> = {};
  if (attributesJson) {
    try {
      const parsed = JSON.parse(attributesJson) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) current = { ...(parsed as Record<string, unknown>) };
    } catch {
      current = {};
    }
  }
  const existing = readEscrowMoney(attributesJson);
  current.escrowMoney = {
    send: patch.send ?? existing.send,
    receive: patch.receive ?? existing.receive,
  };
  return JSON.stringify(current);
}

export function fieldName(prefix: string, name: string) {
  if (!prefix) return name;
  return `${prefix}${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
}

function storedDestination(value: unknown): EscrowDestination | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  try {
    return parseEscrowDestination(record.rail, record);
  } catch {
    return null;
  }
}

function cleanEmail(value: unknown) {
  const email = String(value ?? "").trim().toLowerCase();
  if (email.length < 6 || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function cleanText(value: unknown, min: number, max: number) {
  const text = String(value ?? "").replace(/[\u0000-\u001F]+/g, " ").trim().replace(/\s+/g, " ");
  if (!text) return null;
  if (text.length < min || text.length > max) return null;
  return text;
}

function cleanAccountNumber(value: unknown) {
  const number = String(value ?? "").replace(/\s+/g, "");
  return /^[A-Za-z0-9]{6,34}$/.test(number) ? number : null;
}

export function normalizeEscrowPhone(value: unknown) {
  const digits = String(value ?? "").replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("254") && local.length === 12) local = `0${local.slice(3)}`;
  if (local.length === 9 && local.startsWith("7")) local = `0${local}`;
  return /^07\d{8}$/.test(local) ? local : null;
}

function formatPhone(phone: string) {
  return phone.length === 10 ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone;
}
