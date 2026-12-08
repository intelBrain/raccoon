"use client";

import { useState } from "react";

type PendingPost = {
  id: string;
  name: string;
  role: string;
  stars: number;
  quote: string;
};

export function FeedbackReview({ initial }: { initial: PendingPost[] }) {
  const [posts, setPosts] = useState(initial);
  const [error, setError] = useState("");

  async function decide(id: string, decision: "approved" | "declined") {
    setError("");
    const response = await fetch("/api/admin/feedback-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, decision }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      setError(result.error || "Could not update that post.");
      return;
    }
    setPosts((current) => current.filter((post) => post.id !== id));
  }

  if (posts.length === 0) return <p className="text-sm text-slate-500">No posts waiting.</p>;
  return (
    <ul className="grid gap-3">
      {posts.map((post) => (
        <li key={post.id} className="rounded-xl border border-slate-200 p-3">
          <p className="text-sm font-semibold">{post.name} · {post.role === "business" ? "Business" : "Talent"} · {post.stars} / 5</p>
          <p className="mt-1 text-sm text-slate-600">{post.quote}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="button-primary min-h-10 rounded-full px-3 text-sm" onClick={() => void decide(post.id, "approved")}>Approve</button>
            <button type="button" className="button-ghost min-h-10 rounded-full px-3 text-sm" onClick={() => void decide(post.id, "declined")}>Decline</button>
          </div>
        </li>
      ))}
      {error ? <li className="text-sm text-rose-700" role="alert">{error}</li> : null}
    </ul>
  );
}
