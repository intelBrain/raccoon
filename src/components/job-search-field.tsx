"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { JobSuggestion } from "@/lib/job-suggestions";

type Suggestion = Omit<JobSuggestion, "skills">;

export function JobSearchField({ name = "q", initial = "", label = "Search jobs", placeholder = "Job title, skill, or company" }: {
  name?: string;
  initial?: string;
  label?: string;
  placeholder?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [query, setQuery] = useState(initial);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [matched, setMatched] = useState(true);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const router = useRouter();

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  function cancelClose() {
    if (closeTimer.current === null) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;
    const timer = window.setTimeout(() => {
      void fetch(`/api/jobs/suggest?q=${encodeURIComponent(query)}`, { signal: controller.signal, cache: "no-store" })
        .then((response) => response.ok ? response.json() : { suggestions: [], matched: true })
        .then((result: { suggestions?: Suggestion[]; matched?: boolean } | null) => {
          if (ignore) return;
          setSuggestions(result?.suggestions ?? []);
          setMatched(result?.matched !== false);
          setActive(-1);
        })
        .catch(() => undefined);
    }, 120);
    return () => {
      ignore = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      setBox({ top: rect.bottom + 6, left: rect.left, width: Math.max(rect.width, 260) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, suggestions.length, query]);

  function choose(job: Suggestion) {
    router.push(`/jobs/${job.slug}`);
  }

  const list = open && box && suggestions.length ? (
    <ul
      id={listId}
      role="listbox"
      className="job-suggest-list"
      style={{ top: box.top, left: box.left, width: box.width }}
    >
      {query.trim() && !matched ? <li className="job-suggest-note">No exact match. Open roles:</li> : null}
      {suggestions.map((job, index) => (
        <li key={job.slug} role="option" aria-selected={index === active} id={`${listId}-${index}`}>
          <a
            href={`/jobs/${job.slug}`}
            className={index === active ? "is-active" : undefined}
            onMouseDown={(event) => {
              event.preventDefault();
              cancelClose();
            }}
            onClick={(event) => {
              event.preventDefault();
              choose(job);
            }}
          >
            <span>{job.title}</span>
            <small>{job.company} · {job.location}</small>
          </a>
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div className="job-suggest relative min-w-0">
      <input
        ref={inputRef}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-expanded={open && suggestions.length > 0}
        role="combobox"
        name={name}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          cancelClose();
          setOpen(true);
        }}
        onBlur={() => {
          cancelClose();
          closeTimer.current = window.setTimeout(() => setOpen(false), 180);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            return;
          }
          if (!suggestions.length || !open) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((current) => (current + 1) % suggestions.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
          } else if (event.key === "Enter" && active >= 0) {
            event.preventDefault();
            choose(suggestions[active]);
          }
        }}
      />
      {list ? createPortal(list, document.body) : null}
    </div>
  );
}
