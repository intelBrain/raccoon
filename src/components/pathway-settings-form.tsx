import type { PathwaySettings } from "@/lib/pathways";

export function PathwaySettingsForm({ settings, returnTo }: { settings: PathwaySettings; returnTo: string }) {
  return (
    <form action="/api/admin/pathways" method="post" className="grid gap-3 text-sm">
      <input type="hidden" name="returnTo" value={returnTo} />
      <label className="flex items-start gap-2">
        <input type="checkbox" name="studentPath" value="yes" defaultChecked={settings.studentPath} />
        <span>Student and early-career path on talent dashboards</span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="teamProjects" value="yes" defaultChecked={settings.teamProjects} />
        <span>Small teams of 2 to 4 on projects</span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="firstJobs" value="yes" defaultChecked={settings.firstJobs} />
        <span>Junior-friendly roles and first verified project labels</span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="outcomeGallery" value="yes" defaultChecked={settings.outcomeGallery} />
        <span>Public gallery of Outcome Cards with a written result</span>
      </label>
      <button type="submit" className="button-primary w-fit min-h-11 rounded-xl px-4 text-sm font-semibold">Save pathway settings</button>
    </form>
  );
}
