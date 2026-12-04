"use client";

import { useSyncExternalStore } from "react";

const FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: "short",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
};

function formatTimestamp(dateTime: string, timeZone: string, deadline: boolean) {
  const formatted = new Intl.DateTimeFormat("en", {
    ...FORMAT_OPTIONS,
    timeZone,
  }).format(new Date(dateTime));
  if (!deadline) return formatted;
  return `${formatted} · ${timeZone}`;
}

export function LocalizedTimestamp({
  dateTime,
  className,
  timeZone,
  deadline = false,
}: {
  dateTime: string;
  className?: string;
  timeZone?: string | null;
  deadline?: boolean;
}) {
  const label = useSyncExternalStore(
    () => () => {},
    () => formatTimestamp(dateTime, timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone, deadline),
    () => formatTimestamp(dateTime, timeZone || "UTC", deadline),
  );

  return (
    <time dateTime={dateTime} className={className} title={label}>
      {label}
    </time>
  );
}
