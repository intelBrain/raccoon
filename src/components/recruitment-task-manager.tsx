"use client";

import { useState, type FormEvent } from "react";
import { RECRUITMENT_TASK_KINDS } from "@/lib/recruitment-policy";

export type RecruitmentTaskView = {
  id: string;
  kind: string;
  title: string;
  instructions: string;
  filename: string | null;
  responseText: string | null;
  responseFilename: string | null;
  status: string;
  score: number | null;
  feedback: string | null;
  dueAt: Date | string | null;
};

const KIND_LABELS: Record<string, string> = {
  interview: "Interview",
  assessment: "Assessment / performance",
  document: "Candidate document",
  contract: "Contract",
  code_of_conduct: "Code of conduct",
};

export function RecruitmentTaskManager({
  applicationId,
  tasks,
}: {
  applicationId: string;
  tasks: RecruitmentTaskView[];
}) {
  const [kind, setKind] = useState<(typeof RECRUITMENT_TASK_KINDS)[number]>("interview");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const file = form.elements.namedItem("file");
    const fileInput = file instanceof HTMLInputElement ? file : null;
    if ((kind === "interview" || kind === "assessment") && !fileInput?.files?.length) {
      event.preventDefault();
      setError("Attach the interview or assessment file before assigning it.");
      return;
    }
    setError("");
  }

  return (
    <details className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer text-xs font-semibold text-sky-800">
        Recruitment steps · {tasks.length}
      </summary>
      {tasks.length ? (
        <div className="mt-3 space-y-3">
          {tasks.map((task) => (
            <article key={task.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{task.title}</p>
                  <p className="mt-0.5 capitalize text-slate-500">{KIND_LABELS[task.kind] ?? task.kind.replaceAll("_", " ")} · {task.status.replaceAll("_", " ")}</p>
                </div>
                {task.dueAt ? <time className="text-slate-500" dateTime={new Date(task.dueAt).toISOString()}>Due {new Date(task.dueAt).toLocaleDateString()}</time> : null}
              </div>
              <p className="mt-2 whitespace-pre-wrap leading-5 text-slate-600">{task.instructions}</p>
              {task.filename ? <a className="mt-2 inline-flex font-semibold text-sky-800 underline" href={`/api/recruitment/tasks/${task.id}/file`}>Download task file · {task.filename}</a> : null}
              {task.responseText ? <p className="mt-2 whitespace-pre-wrap rounded-md bg-white p-2 leading-5">{task.responseText}</p> : null}
              {task.responseFilename ? <a className="mt-2 block font-semibold text-sky-800 underline" href={`/api/recruitment/tasks/${task.id}/file?purpose=response`}>Download candidate file · {task.responseFilename}</a> : null}
              {task.score !== null ? <p className="mt-2 font-semibold">Performance score: {task.score}/100</p> : null}
              {task.feedback ? <p className="mt-1 whitespace-pre-wrap text-slate-600">Feedback: {task.feedback}</p> : null}
              {["submitted", "signed"].includes(task.status) ? (
                <form className="mt-3 grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-2" method="post" action={`/api/recruitment/tasks/${task.id}/review`}>
                  <label>
                    <span className="text-slate-500">Review decision</span>
                    <select name="decision" defaultValue="approved" className="theme-input mt-1 w-full rounded-lg border px-2 py-2">
                      <option value="approved">Approve / complete</option>
                      <option value="revision_requested">Request an update</option>
                    </select>
                  </label>
                  <label>
                    <span className="text-slate-500">Performance score (optional)</span>
                    <input name="score" type="number" min={0} max={100} className="theme-input mt-1 w-full rounded-lg border px-2 py-2" />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="text-slate-500">Feedback</span>
                    <textarea name="feedback" rows={2} maxLength={4000} className="theme-input mt-1 w-full rounded-lg border px-2 py-2" />
                  </label>
                  <button className="button-primary min-h-9 rounded-lg px-3 font-semibold sm:col-span-2">Save review</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      ) : <p className="mt-3 text-xs text-slate-500">No recruitment steps assigned yet.</p>}

      <form className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2" method="post" encType="multipart/form-data" action={`/api/applications/${applicationId}/recruitment-tasks`} onSubmit={submit}>
        <label className="text-xs">
          <span className="text-slate-500">Step type</span>
          <select name="kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className="theme-input mt-1 w-full rounded-lg border px-2 py-2">
            {RECRUITMENT_TASK_KINDS.map((option) => <option key={option} value={option}>{KIND_LABELS[option]}</option>)}
          </select>
        </label>
        <label className="text-xs">
          <span className="text-slate-500">Due date (optional)</span>
          <input name="dueAt" type="date" className="theme-input mt-1 w-full rounded-lg border px-2 py-2" />
        </label>
        <label className="text-xs sm:col-span-2">
          <span className="text-slate-500">Title</span>
          <input name="title" required minLength={3} maxLength={150} className="theme-input mt-1 w-full rounded-lg border px-2 py-2" placeholder="e.g. Product design interview" />
        </label>
        <label className="text-xs sm:col-span-2">
          <span className="text-slate-500">Instructions or terms (20–10,000 characters)</span>
          <textarea name="instructions" required minLength={20} maxLength={10000} rows={3} className="theme-input mt-1 w-full rounded-lg border px-2 py-2" />
        </label>
        <label className="text-xs sm:col-span-2">
          <span className="text-slate-500">PDF or DOCX attachment {(kind === "interview" || kind === "assessment") ? "(required)" : "(optional)"}</span>
          <input name="file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required={kind === "interview" || kind === "assessment"} className="theme-input mt-1 block w-full rounded-lg border px-2 py-2" />
          <span className="mt-1 block text-slate-500">Private file, maximum 5 MB.</span>
        </label>
        <button className="button-primary min-h-10 rounded-lg px-3 text-xs font-semibold sm:col-span-2">Assign recruitment step</button>
      </form>
      {error ? <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p> : null}
    </details>
  );
}
