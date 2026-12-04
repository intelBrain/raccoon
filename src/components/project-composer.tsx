"use client";

import { useMemo, useState } from "react";
import { DeadlineField } from "@/components/deadline-field";

type Source = {
  seekerId: string;
  seekerName: string;
  title: string;
  deliverables: string;
  skills: string;
  timeline: string;
  budget: string;
  note: string;
  previousBudget: string;
};

export function ProjectComposer({
  currencies,
  currency,
  configured,
  error,
  source,
}: {
  currencies: readonly string[];
  currency: string;
  configured: boolean;
  error?: string;
  source: Source | null;
}) {
  const [title, setTitle] = useState(source?.title ?? "");
  const [deliverables, setDeliverables] = useState(source?.deliverables ?? "");
  const [skills, setSkills] = useState(source?.skills ?? "");
  const [timeline, setTimeline] = useState(source?.timeline ?? "");
  const [budget, setBudget] = useState(source?.budget ?? "");
  const [money, setMoney] = useState(currency);
  const [problem, setProblem] = useState("");

  const skillList = useMemo(
    () => skills.split(",").map((item) => item.trim()).filter(Boolean),
    [skills],
  );
  const steps = [
    title.trim().length >= 4 && deliverables.trim().length >= 20,
    skillList.length > 0 && timeline.trim().length >= 2,
    /^\d+(\.\d{1,2})?$/.test(budget.trim()),
  ];
  const done = steps.filter(Boolean).length;

  function validate() {
    const name = title.trim();
    const work = deliverables.trim();
    const when = timeline.trim();
    const amount = budget.trim();
    if (name.length < 4 || name.length > 80) return "Enter a project title between 4 and 80 characters.";
    if (work.length < 20 || work.length > 2000) return "Describe the deliverables in 20 to 2000 characters.";
    if (skillList.length === 0) return "Add at least one skill, separated by commas.";
    if (skillList.length > 20) return "List at most 20 skills.";
    if (skillList.some((skill) => skill.length > 40)) return "Each skill must be 40 characters or fewer.";
    if (when.length < 2 || when.length > 80) return "Enter a timeline, such as 2 weeks or 10 days.";
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) return "Enter a budget with up to two decimal places, such as 1500 or 1500.50.";
    const [whole, fraction = ""] = amount.split(".");
    const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (!Number.isSafeInteger(minor) || minor < 100 || minor > 100_000_000) {
      return "Enter a budget from 1.00 to 1,000,000.00.";
    }
    if (!/^[A-Z]{3}$/.test(money)) return "Choose a 3-letter currency.";
    return "";
  }

  return (
    <form
      action="/api/projects"
      method="post"
      className="project-composer"
      onSubmit={(event) => {
        const message = validate();
        if (!message) {
          setProblem("");
          return;
        }
        event.preventDefault();
        setProblem(message);
      }}
    >
      {source ? <input type="hidden" name="seekerId" value={source.seekerId} /> : null}
      <div className="composer-progress" aria-label="Posting progress">
        <span className="composer-progress-bar" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <p className="text-sm text-[var(--muted)]">{done} of {steps.length} sections ready. You can finish this on one page.</p>
      {error ? <p role="alert" className="form-alert form-alert-error">{error}</p> : null}
      {problem ? <p role="alert" className="form-alert form-alert-error">{problem}</p> : null}
      {!configured ? (
        <p role="status" className="form-alert form-alert-warning">
          Payment is not configured. You can still post. Talent is not marked paid until Paystack confirms the charge.
        </p>
      ) : null}
      <div className="composer-layout">
        <div className="grid gap-4">
          <label className="composer-field">
            <span>Project title</span>
            <input name="title" required minLength={4} maxLength={80} placeholder="Landing page redesign" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          {source ? (
            <label className="composer-field">
              <span>Note for {source.seekerName}</span>
              <input name="note" maxLength={280} placeholder="What you want to do together this time" defaultValue={source.note} />
            </label>
          ) : null}
          <label className="composer-field">
            <span>Deliverables</span>
            <textarea name="deliverables" required minLength={20} maxLength={2000} rows={5} placeholder="What the finished work includes, in plain language" value={deliverables} onChange={(event) => setDeliverables(event.target.value)} />
          </label>
          <label className="composer-field">
            <span>Skills</span>
            <input name="skills" required maxLength={400} placeholder="Design, Writing" value={skills} onChange={(event) => setSkills(event.target.value)} />
          </label>
          <label className="composer-field">
            <span>Timeline</span>
            <input name="timeline" required minLength={2} maxLength={80} placeholder="2 weeks" value={timeline} onChange={(event) => setTimeline(event.target.value)} />
          </label>
          <DeadlineField />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="composer-field">
              <span>Budget</span>
              <input name="budget" required inputMode="decimal" placeholder="1500.00" value={budget} onChange={(event) => setBudget(event.target.value)} />
            </label>
            <label className="composer-field">
              <span>Currency</span>
              <select name="currency" value={money} onChange={(event) => setMoney(event.target.value)}>
                {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs text-[var(--muted)]">
            {source
              ? `Previous budget was ${source.previousBudget}. Change it if this invitation is different. Payment is not skipped.`
              : "The budget is stored in the currency you choose. You pay when you accept someone."}
          </p>
          <button className="button-primary promise-cta" type="submit">{source ? "Send invitation" : "Post project"}</button>
        </div>
        <aside className="composer-preview" aria-label="Public project card preview">
          <p className="eyebrow-label">LIVE PREVIEW</p>
          <article className="project-card">
            <h2>{title.trim() || "Project title"}</h2>
            <p className="project-card-meta">{timeline.trim() || "Timeline"} · {budget.trim() ? `${money} ${budget.trim()}` : "Budget"}</p>
            <p className="project-card-copy">{deliverables.trim() || "Deliverables appear here as you type."}</p>
            <div className="project-card-skills">
              {(skillList.length ? skillList : ["Skills"]).map((skill) => <span key={skill}>{skill}</span>)}
            </div>
          </article>
          <p className="text-xs text-[var(--muted)]">This is how the public card will read. It is not published until you post.</p>
        </aside>
      </div>
    </form>
  );
}
