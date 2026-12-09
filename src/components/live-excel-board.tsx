"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CopyLiveLink } from "@/components/copy-live-link";
import { formatStamp } from "@/lib/reports/format";

type Sheet = { name: string; columns: string[]; rows: string[][] };

export function LiveExcelBoard({
  token,
  shareUrl,
  names,
  initialSheet,
  updatedAt,
}: {
  token: string;
  shareUrl: string;
  names: string[];
  initialSheet: Sheet | null;
  updatedAt: string;
}) {
  const [sheet, setSheet] = useState(initialSheet);
  const [updated, setUpdated] = useState(updatedAt);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const sheetName = useRef(initialSheet?.name ?? "");
  const updatedAtMs = useRef(Date.now());
  const pendingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (pendingRef.current || !sheetName.current) return;
    pendingRef.current = true;
    setPending(true);
    setNote("");
    try {
      const response = await fetch(`/api/live/${token}?format=json&sheet=${encodeURIComponent(sheetName.current)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("unavailable");
      const payload = await response.json() as { generatedAt?: string; sheet?: Sheet | null };
      if (payload.sheet && payload.sheet.name === sheetName.current) setSheet(payload.sheet);
      if (payload.generatedAt) setUpdated(payload.generatedAt);
      updatedAtMs.current = Date.now();
    } catch {
      setNote("Refresh failed");
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }, [token]);

  useEffect(() => {
    sheetName.current = sheet?.name ?? initialSheet?.name ?? "";
  }, [sheet?.name, initialSheet?.name]);

  useEffect(() => {
    const tick = () => {
      if (document.hidden || Date.now() - updatedAtMs.current < 45_000) return;
      void refresh();
    };
    const id = window.setInterval(tick, 15_000);
    const onShow = () => tick();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [refresh]);

  const stamp = formatStamp(new Date(updated));

  return (
    <>
      <div className="live-excel-bar">
        <p>Updated {stamp}</p>
        <div>
          <button className="live-share-button" type="button" onClick={() => void refresh()} disabled={pending}>
            {pending ? "Refreshing" : "Refresh"}
          </button>
          <CopyLiveLink url={shareUrl} />
          <a href={`/api/live/${token}?format=xlsx`}>Excel</a>
          <a href={`/api/live/${token}?format=pdf`}>PDF</a>
        </div>
      </div>
      {note ? <p className="live-excel-note" role="status">{note}</p> : null}
      <nav className="live-excel-tabs" aria-label="Worksheets">
        {names.map((name) => (
          <a key={name} href={`/live/${token}?sheet=${encodeURIComponent(name)}`} aria-current={name === sheet?.name ? "page" : undefined}>{name}</a>
        ))}
      </nav>
      {sheet ? (
        <div className={`live-excel-grid${pending ? " is-refreshing" : ""}`}>
          <table>
            <thead>
              <tr>{sheet.columns.map((column) => <th key={column}>{column}</th>)}</tr>
            </thead>
            <tbody>
              {sheet.rows.length === 0 ? (
                <tr><td colSpan={sheet.columns.length}>No records.</td></tr>
              ) : sheet.rows.map((row, index) => (
                <tr key={index}>
                  {sheet.columns.map((column, cell) => <td key={column}>{row[cell] ?? "—"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
