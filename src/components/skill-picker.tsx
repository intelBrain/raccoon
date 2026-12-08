"use client";

import { useMemo, useState } from "react";
import { MAX_PROFILE_SKILLS, searchSkills } from "@/lib/skill-catalog";

export function SkillPicker({ selected }: { selected: string[] }) {
  const [chosen, setChosen] = useState(selected.slice(0, MAX_PROFILE_SKILLS));
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchSkills(query), [query]);
  const chosenKeys = new Set(chosen.map((skill) => skill.toLowerCase()));

  function add(skill: string) {
    if (chosenKeys.has(skill.toLowerCase()) || chosen.length >= MAX_PROFILE_SKILLS) return;
    setChosen((current) => [...current, skill]);
  }

  function remove(skill: string) {
    setChosen((current) => current.filter((item) => item.toLowerCase() !== skill.toLowerCase()));
  }

  return (
    <form className="skill-picker" action="/api/profile/skills" method="post">
      <p className="text-sm text-slate-600">{chosen.length} of {MAX_PROFILE_SKILLS} selected. Businesses see these on your profile, and they are used to match roles and projects.</p>
      <div className="skill-picker-chosen" aria-label="Selected skills">
        {chosen.length === 0 ? <p className="text-sm text-slate-500">No skills selected yet.</p> : chosen.map((skill) => (
          <button key={skill} type="button" className="skill-chip" onClick={() => remove(skill)}>
            {skill} <span aria-hidden="true">×</span>
            <span className="sr-only">Remove {skill}</span>
          </button>
        ))}
      </div>
      {chosen.map((skill) => <input key={skill} type="hidden" name="skill" value={skill} />)}
      <label className="skill-picker-search">
        Search skills
        <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={80} placeholder="Try Python, nursing, or design" />
      </label>
      <div className="skill-picker-results" role="list">
        {results.map((skill) => {
          const added = chosenKeys.has(skill.toLowerCase());
          return (
            <button key={skill} type="button" role="listitem" className={added ? "is-selected" : undefined} aria-pressed={added} disabled={added || chosen.length >= MAX_PROFILE_SKILLS} onClick={() => add(skill)}>
              {skill}
            </button>
          );
        })}
      </div>
      <button className="button-primary min-h-11 rounded-full px-4 text-sm" type="submit" disabled={chosen.length === 0}>Save skills</button>
    </form>
  );
}
