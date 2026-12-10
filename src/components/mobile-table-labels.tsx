"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TABLE_SCOPE = ".fl-app table, .admin-shell table, .seeker-workspace table, .employer-workspace table, .admin-dashboard table";

/** Copies each column heading onto its cells so narrow screens can stack the row. */
export function MobileTableLabels() {
  const pathname = usePathname();

  useEffect(() => {
    let frame = 0;

    const label = () => {
      document.querySelectorAll<HTMLTableElement>(TABLE_SCOPE).forEach((table) => {
        if (table.closest(".live-excel, .live-excel-grid")) return;
        const headers = [...table.querySelectorAll(":scope > thead th, :scope > thead td")].map((cell) =>
          (cell.textContent ?? "").replace(/\s+/g, " ").trim(),
        );
        if (!headers.some(Boolean)) return;
        table.dataset.stacked = "true";
        table.classList.add("stacked-table");
        table.querySelectorAll(":scope > tbody > tr").forEach((row) => {
          [...row.children].forEach((cell, index) => {
            if (!(cell instanceof HTMLTableCellElement)) return;
            const name = headers[index];
            if (name && cell.colSpan === 1) {
              cell.dataset.label = name;
              cell.classList.add("stack-label");
            } else {
              delete cell.dataset.label;
              cell.classList.remove("stack-label");
            }
          });
        });
      });
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(label);
    };

    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}
