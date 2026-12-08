export function CareerPath({
  stageLabel,
  steps,
  next,
}: {
  stageLabel: string;
  steps: { label: string; done: boolean }[];
  next: string;
}) {
  return (
    <section className="career-path" aria-label="Progress">
      <p className="career-path-stage">{stageLabel}</p>
      <ol className="career-path-steps">
        {steps.map((step, index) => {
          const current = !step.done && steps.slice(0, index).every((item) => item.done);
          return (
            <li key={step.label} className={step.done ? "is-done" : current ? "is-current" : ""}>
              <span className="career-path-mark" aria-hidden="true">{step.done ? "✓" : index + 1}</span>
              <span className="career-path-label">{step.label}</span>
            </li>
          );
        })}
      </ol>
      <p>{next}</p>
    </section>
  );
}
