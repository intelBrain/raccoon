import { RESPONSE_WINDOWS } from "@/lib/response-window";

export function ResponseWindowField({ defaultValue }: { defaultValue?: number | null }) {
  return (
    <label className="block text-sm">
      <span className="text-slate-500">Reply window</span>
      <select name="responseHours" required defaultValue={defaultValue ?? ""} className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
        <option value="" disabled>Choose a reply window</option>
        {RESPONSE_WINDOWS.map((item) => <option key={item.hours} value={item.hours}>{item.label}</option>)}
      </select>
      <span className="mt-1 block text-xs text-slate-500">Talent see this only after they pay the Direct Connect fee.</span>
    </label>
  );
}
