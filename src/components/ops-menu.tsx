"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ExcelExport } from "@/components/excel-export";

type Section = { href: string; label: string; download?: boolean; excel?: string };

export function OpsMenu({ sections, label }: { sections: Section[]; label: string }) {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const firstHash = sections.find((section) => section.href.startsWith("#"))?.href ?? "";
  return (
    <nav aria-label={label}>
      <ul>
        {sections.map((section) => {
          const current = section.download
            ? false
            : section.href.startsWith("#")
              ? hash === section.href || (hash === "" && section.href === firstHash)
              : pathname === section.href;
          return (
            <li key={`${section.href}-${section.label}`}>
              {section.excel ? (
                <ExcelExport scope={section.excel} appearance="ops" />
              ) : section.download ? (
                <a href={section.href} download>{section.label}</a>
              ) : (
                <Link href={section.href} aria-current={current ? "page" : undefined}>{section.label}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
