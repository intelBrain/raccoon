export function TalentFilters({ action, skill }: { action: string; skill?: string; sort?: string }) {
  return (
    <form method="get" action={action} className="listing-search">
      <input name="skill" defaultValue={skill ?? ""} maxLength={40} placeholder="Search talent" aria-label="Search talent" />
      <button className="listing-search-button" type="submit">Search</button>
    </form>
  );
}
