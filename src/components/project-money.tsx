import { usdQuote } from "@/lib/fx";
import { conversionCaption, formatProjectMoney } from "@/lib/project-loop";

export async function ProjectMoney({
  amountMinor,
  currency,
}: {
  amountMinor: number;
  currency: string;
}) {
  const code = currency.trim().toUpperCase();
  const quote = code === "USD" ? null : await usdQuote(code).catch(() => null);
  const caption = conversionCaption(amountMinor, code, quote);
  return (
    <span>
      <span className="font-semibold">{formatProjectMoney(amountMinor, code)}</span>
      {caption ? <span className="font-normal text-slate-500"> · {caption}</span> : null}
      {!caption && code !== "USD" ? <span className="font-normal text-slate-500"> · Conversion is unavailable.</span> : null}
    </span>
  );
}
