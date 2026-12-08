const OUTCOMES = [
  {
    title: "Product landing page",
    skills: ["Design", "Writing"],
    outcome: "The page is finished, with the files and a short note of what changed.",
    date: "12 March 2026",
  },
  {
    title: "Customer data cleanup",
    skills: ["Data", "Spreadsheets"],
    outcome: "The customer list is clean, with a note of every fix.",
    date: "27 February 2026",
  },
  {
    title: "Feature prototype",
    skills: ["Engineering"],
    outcome: "The prototype works, with the steps to hand it over.",
    date: "9 January 2026",
  },
];

const PROJECTS = [
  {
    title: "Product landing page",
    studio: "Example studio",
    skills: ["Design", "Writing"],
    budget: "£800",
    copy: "A finished page, the source files, and a short note of what changed.",
    status: "Open",
    date: "12 March 2026",
  },
  {
    title: "Customer data cleanup",
    studio: "Example studio",
    skills: ["Data", "Spreadsheets"],
    budget: "£450",
    copy: "A cleaned customer list and a note of every fix.",
    status: "Open",
    date: "27 February 2026",
  },
  {
    title: "Feature prototype",
    studio: "Example studio",
    skills: ["Engineering"],
    budget: "£1,200",
    copy: "A working prototype and the steps to hand it over.",
    status: "Open",
    date: "9 January 2026",
  },
];

export function ExampleNote({ children }: { children: string }) {
  return <p className="example-card-note">{children}</p>;
}

export function ExampleOutcomeCards({ note = "Example. These are not released projects." }: { note?: string }) {
  return (
    <div className="example-preview">
      <ExampleNote>{note}</ExampleNote>
      <ul className="grid gap-3">
        {OUTCOMES.map((card) => (
          <li key={card.title}>
            <article className="outcome-card outcome-card-preview">
              <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
              <span className="outcome-card-title">{card.title}</span>
              <span className="outcome-card-skills">{card.skills.join(" · ")}</span>
              <span className="outcome-card-outcome">{card.outcome}</span>
              <span className="outcome-card-meta">{card.date}</span>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExampleProjectCards({ note = "Example. These are not open projects." }: { note?: string }) {
  return (
    <div className="example-preview">
      <ExampleNote>{note}</ExampleNote>
      <div className="grid gap-3">
        {PROJECTS.map((card) => (
          <article key={card.title} className="surface-card project-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="outcome-card-title">{card.title}</p>
                <p className="project-card-meta">{card.studio}</p>
              </div>
              <p className="text-sm font-semibold">{card.budget}</p>
            </div>
            <p className="project-card-copy">{card.copy}</p>
            <p className="outcome-card-skills">{card.skills.join(" · ")}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
              <span className="status-badge is-pending">{card.status}</span>
              <span className="outcome-card-meta">{card.date}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function ExampleJobCards({ note = "Example. These are not open roles." }: { note?: string }) {
  const jobs = [
    { title: "Product designer", meta: "Example studio · London · Remote · Contract", skills: "Design · Prototyping", pay: "£45,000 – £60,000 GBP" },
    { title: "Data specialist", meta: "Example studio · Remote · Contract", skills: "Data · Spreadsheets", pay: "£40,000 – £52,000 GBP" },
  ];
  return (
    <div className="example-preview">
      <ExampleNote>{note}</ExampleNote>
      <div className="grid gap-3">
        {jobs.map((job) => (
          <article key={job.title} className="surface-card job-result-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-4">
                <span className="company-avatar" aria-hidden="true">E</span>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">{job.title}</h3>
                  <p className="mt-1 text-sm text-[var(--muted)]">{job.meta}</p>
                </div>
              </div>
              <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="job-meta-pill">Remote</span>
              <span className="job-meta-pill">Contract</span>
              <span className="job-salary">{job.pay}</span>
            </div>
            <p className="outcome-card-skills mt-3">{job.skills}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function ExampleApplicantList() {
  const people = [
    { stage: "Applied", title: "Product landing page", skills: "Design · Writing", date: "12 March 2026" },
    { stage: "Shortlisted", title: "Customer data cleanup", skills: "Data · Spreadsheets", date: "27 February 2026" },
    { stage: "Interviewed", title: "Feature prototype", skills: "Engineering", date: "9 January 2026" },
  ];
  return (
    <div className="example-preview">
      <ExampleNote>Example. These are not real applicants.</ExampleNote>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {people.map((person) => (
          <article key={person.stage} className="pipeline-item text-sm">
            <p className="flex flex-wrap items-center justify-between gap-2 font-medium">
              <span>Example applicant</span>
              <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
            </p>
            <p className="outcome-card-skills">{person.skills}</p>
            <p className="project-card-meta">{person.title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="status-badge is-pending">{person.stage}</span>
              <span className="outcome-card-meta">{person.date}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function ExampleApplicationList() {
  return (
    <div className="example-preview">
      <ExampleNote>Example. This is not an application on your account.</ExampleNote>
      <article className="seeker-application">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold">Product designer</p>
            <p className="mt-1 text-sm text-[var(--muted)]">Example studio</p>
          </div>
          <span className="status-badge is-pending">Reviewing</span>
        </div>
        <p className="mt-3 text-sm text-[var(--secondary)]">Current step: reviewing. Skills: Design · Prototyping. Applied 12 March 2026.</p>
        <span className="outcome-card-badge outcome-card-badge-preview mt-3">Example</span>
      </article>
    </div>
  );
}

export function ExampleConnection() {
  return (
    <li className="pipeline-item">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">Product designer</span>
        <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
      </span>
      <p className="project-card-meta">Example studio · contact shown after payment clears</p>
      <span className="status-badge is-pending mt-2">Preview</span>
    </li>
  );
}

export function ExampleSavedBusiness() {
  return (
    <div className="example-preview">
      <ExampleNote>Example. This business is not saved.</ExampleNote>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-3 text-sm">
        <span>
          <span className="block font-medium">Example studio</span>
          <span className="outcome-card-skills">Saved 12 March 2026</span>
        </span>
        <span className="outcome-card-badge outcome-card-badge-preview">Example</span>
      </div>
    </div>
  );
}

export function ExampleChat() {
  return (
    <div className="example-preview">
      <ExampleNote>Preview. Not a message on this project.</ExampleNote>
      <article className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2">
        <p className="text-xs text-[var(--muted)]">Example studio · 12 March 2026</p>
        <p className="mt-1 text-sm">The first draft looks right. Send the files when they are ready.</p>
      </article>
    </div>
  );
}

export function ExampleFile() {
  return (
    <div className="example-preview">
      <ExampleNote>Preview. Not a file on this project.</ExampleNote>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>landing-notes.pdf <span className="text-[var(--muted)]">· Example studio</span></span>
        <span className="outcome-card-badge outcome-card-badge-preview">Preview</span>
      </div>
    </div>
  );
}

export function ExampleMilestones() {
  const rows = [
    ["Kickoff", "Not started"],
    ["First delivery", "Active"],
    ["Final delivery", "Not started"],
  ];
  return (
    <div className="example-preview">
      <ExampleNote>Preview. These milestones are not on this project.</ExampleNote>
      <ul className="grid gap-2">
        {rows.map(([title, status]) => (
          <li key={title} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] p-3">
            <span className="font-medium">{title}</span>
            <span className="flex items-center gap-2">
              <span className="outcome-card-badge outcome-card-badge-preview">Preview</span>
              <span className={`status-badge ${status === "Active" ? "is-pending" : "is-neutral"}`}>{status}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExampleSkillGraph() {
  const rows = [
    ["Design", "80%"],
    ["Writing", "55%"],
  ];
  return (
    <div className="example-preview">
      <ExampleNote>Example of the skill graph. Not verified work.</ExampleNote>
      <ul className="skill-graph">
        {rows.map(([skill, width]) => (
          <li key={skill}>
            <span className="skill-graph-line">{skill} · example</span>
            <span className="skill-graph-track" aria-hidden="true">
              <span style={{ width }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExampleReview() {
  return (
    <div className="example-preview">
      <ExampleNote>Example of a review summary. Not a completed-project review.</ExampleNote>
      <div className="grid gap-1 text-sm">
        <p>Average 4.8 from example reviews.</p>
        <p className="text-[var(--secondary)]">Outcome quality 4.8 · Communication 4.7 · Reliability 4.9</p>
      </div>
    </div>
  );
}

export function ExampleFigures({ items }: { items: [string, string][] }) {
  return (
    <section className="home-figures grid gap-3 rounded-3xl p-5 sm:p-7" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(10rem, 1fr))" }} aria-label="Example figures">
      {items.map(([label, value]) => (
        <div key={label} className="home-figure px-2 py-2 text-center">
          <p className="outcome-card-badge outcome-card-badge-preview mx-auto">Example</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          <p className="mt-1 text-sm font-medium">{label}</p>
        </div>
      ))}
    </section>
  );
}
