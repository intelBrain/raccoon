import type { RecruitmentTaskView } from "@/components/recruitment-task-manager";

const KIND_LABELS: Record<string, string> = {
  interview: "Interview",
  assessment: "Assessment / performance",
  document: "Requested document",
  contract: "Contract",
  code_of_conduct: "Code of conduct",
};

export function SeekerRecruitmentTasks({ tasks }: { tasks: Array<RecruitmentTaskView & { jobTitle: string; signedAt: Date | string | null; signedName: string | null }> }) {
  if (!tasks.length) {
    return <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">Interview invitations, assessments, document requests, and sign-offs will appear here.</p>;
  }

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      {tasks.map((task) => {
        const canRespond = task.status === "assigned" || task.status === "revision_requested";
        const isSignoff = task.kind === "contract" || task.kind === "code_of_conduct";
        return (
          <article key={task.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">{KIND_LABELS[task.kind] ?? task.kind.replaceAll("_", " ")}</p>
                <h3 className="mt-1 font-semibold">{task.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{task.jobTitle}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.status === "approved" ? "bg-emerald-100 text-emerald-800" : task.status === "revision_requested" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
                {task.status.replaceAll("_", " ")}
              </span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{task.instructions}</p>
            {task.filename ? <a className="mt-3 inline-flex text-sm font-semibold text-sky-800 underline" href={`/api/recruitment/tasks/${task.id}/file`}>Open interview / task file · {task.filename}</a> : null}
            {task.responseText && !canRespond ? <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{task.responseText}</p> : null}
            {task.responseFilename ? <a className="mt-2 block text-sm font-semibold text-sky-800 underline" href={`/api/recruitment/tasks/${task.id}/file?purpose=response`}>View submitted document · {task.responseFilename}</a> : null}
            {task.signedAt ? <p className="mt-2 text-xs text-slate-500">Signed by {task.signedName} on {new Date(task.signedAt).toLocaleString()}</p> : null}
            {task.score !== null ? <p className="mt-3 font-semibold text-slate-800">Performance score: {task.score}/100</p> : null}
            {task.feedback ? <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{task.feedback}</p> : null}

            {canRespond ? (
              <form className="mt-4 space-y-3 border-t border-slate-100 pt-4" method="post" encType="multipart/form-data" action={`/api/recruitment/tasks/${task.id}/respond`}>
                {task.kind === "interview" || task.kind === "assessment" ? (
                  <label className="block text-sm">
                    <span className="text-slate-600">Your response</span>
                    <textarea name="responseText" required minLength={20} maxLength={10000} rows={4} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" placeholder="Share your answer or completed work." />
                  </label>
                ) : null}
                {task.kind === "document" ? (
                  <label className="block text-sm">
                    <span className="text-slate-600">Upload requested document (PDF/DOCX, max 5 MB)</span>
                    <input name="responseFile" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className="theme-input mt-1 block w-full rounded-xl border px-3 py-2" />
                  </label>
                ) : null}
                {isSignoff ? (
                  <label className="flex items-start gap-2 text-sm leading-6 text-slate-600">
                    <input type="checkbox" name="signed" value="yes" required className="mt-1" />
                    <span>I have read the full text above and agree to this {task.kind === "contract" ? "contract" : "code of conduct"}.</span>
                  </label>
                ) : null}
                <button className="button-primary min-h-10 rounded-xl px-4 text-sm font-semibold">
                  {isSignoff ? "Sign and submit" : task.kind === "document" ? "Upload document" : "Submit response"}
                </button>
              </form>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
