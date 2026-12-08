import { destinationLabel, fieldName, type EscrowDestination, type EscrowRail } from "@/lib/escrow-rails";

const CHOICES: { rail: EscrowRail; label: string }[] = [
  { rail: "skrill", label: "Skrill" },
  { rail: "paypal", label: "PayPal" },
  { rail: "mpesa", label: "M-Pesa" },
  { rail: "bank", label: "Bank account" },
];

export function EscrowRailFields({
  prefix = "",
  legend,
  destination = null,
}: {
  prefix?: string;
  legend: string;
  destination?: EscrowDestination | null;
}) {
  const name = (field: string) => fieldName(prefix, field);
  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-3">
        {CHOICES.map((choice) => (
          <label key={choice.rail} className="ops-check text-sm">
            <input type="radio" name={name("method")} value={choice.rail} defaultChecked={destination?.rail === choice.rail} required />
            {choice.label}
          </label>
        ))}
      </div>
      <label className="grid gap-1 text-sm">
        Skrill or PayPal email
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("email")} type="email" autoComplete="email" defaultValue={destination?.email ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        M-Pesa number
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("phone")} inputMode="tel" autoComplete="tel" placeholder="07…" defaultValue={destination?.phone ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        Account name
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("accountName")} autoComplete="name" defaultValue={destination?.accountName ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        Bank
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("bankName")} defaultValue={destination?.bankName ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        Account number
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("accountNumber")} autoComplete="off" defaultValue={destination?.accountNumber ?? ""} />
      </label>
      <label className="grid gap-1 text-sm">
        Branch, if the bank uses one
        <input className="theme-input min-h-11 rounded-xl border px-3" name={name("branch")} defaultValue={destination?.branch ?? ""} />
      </label>
    </fieldset>
  );
}

export function EscrowMoneyAccounts({
  send,
  receive,
}: {
  send: EscrowDestination | null;
  receive: EscrowDestination | null;
}) {
  return (
    <section id="escrow-money" className="surface-card grid gap-4">
      <div>
        <h2 className="text-lg font-semibold">Escrow accounts</h2>
        <p className="mt-1 text-sm text-slate-600">Choose Skrill, PayPal, M-Pesa, or a bank account. Sending pays into escrow. Receiving is where released project pay is sent.</p>
      </div>
      <form action="/api/escrow-account" method="post" className="grid gap-3">
        <input type="hidden" name="side" value="send" />
        {send ? <p className="text-sm">Sending with {destinationLabel(send)}.</p> : null}
        <EscrowRailFields legend="Send money into escrow" destination={send} />
        <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Save sending account</button>
      </form>
      <form action="/api/escrow-account" method="post" className="grid gap-3">
        <input type="hidden" name="side" value="receive" />
        {receive ? <p className="text-sm">Receiving with {destinationLabel(receive)}.</p> : null}
        <EscrowRailFields legend="Receive money from escrow" destination={receive} />
        <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Save receiving account</button>
      </form>
    </section>
  );
}
