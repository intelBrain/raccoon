export function ReviewSignal({
  average,
  count,
  outcomeQuality,
  communication,
  reliability,
}: {
  average: number | null;
  count: number;
  outcomeQuality?: number | null;
  communication?: number | null;
  reliability?: number | null;
}) {
  if (!count || average == null) {
    return <p className="text-sm text-slate-600">No completed-project reviews yet.</p>;
  }
  const shown = (value: number) => value.toLocaleString("en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const noun = count === 1 ? "completed-project review" : "completed-project reviews";
  return (
    <div className="grid gap-1 text-sm text-slate-800">
      <p>Average {shown(average)} from {count} {noun}.</p>
      {outcomeQuality != null && communication != null && reliability != null ? (
        <p className="text-slate-600">Outcome quality {shown(outcomeQuality)} · Communication {shown(communication)} · Reliability {shown(reliability)}</p>
      ) : null}
    </div>
  );
}
