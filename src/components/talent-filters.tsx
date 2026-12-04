export function TalentFilters({ action, skill, sort }: { action: string; skill?: string; sort?: string }) {
  return (
    <form method="get" action={action} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:items-end">
      <label className="grid gap-1 text-sm">
        <span className="text-slate-600">Verified skill</span>
        <input name="skill" defaultValue={skill ?? ""} maxLength={40} placeholder="Machine Learning" className="theme-input min-h-11 w-full rounded-xl border px-3" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-slate-600">Sort</span>
        <select name="sort" defaultValue={sort === "projects" ? "projects" : "match"} className="theme-input min-h-11 w-full rounded-xl border px-3">
          <option value="match">Best skill match</option>
          <option value="projects">Most verified projects</option>
        </select>
      </label>
      <button className="button-ghost min-h-11 rounded-full px-4 text-sm">Filter talent</button>
    </form>
  );
}
