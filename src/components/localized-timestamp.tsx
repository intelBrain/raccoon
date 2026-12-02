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

function formatTimestamp(dateTime: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en", {
    ...FORMAT_OPTIONS,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(dateTime));
}

export function LocalizedTimestamp({
  dateTime,
  className,
}: {
  dateTime: string;
  className?: string;
}) {
  const label = useSyncExternalStore(
    () => () => {},
    () => formatTimestamp(dateTime, Intl.DateTimeFormat().resolvedOptions().timeZone),
    () => formatTimestamp(dateTime, "UTC"),
  );

  return (
    <time dateTime={dateTime} className={className} title={label}>
      {label}
    </time>
  );
}
