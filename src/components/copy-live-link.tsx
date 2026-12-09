"use client";

import { useState } from "react";

export function CopyLiveLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="live-share-button"
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }}
    >
      {copied ? "Link copied" : "Copy share link"}
    </button>
  );
}
