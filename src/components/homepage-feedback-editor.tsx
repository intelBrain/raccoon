"use client";

import { useState, type FormEvent } from "react";
import {
  DEFAULT_FEEDBACK,
  FEEDBACK_LIMIT,
  FEEDBACK_NAME_MAX,
  FEEDBACK_QUOTE_MAX,
  inspectFeedbackPosts,
  type FeedbackPost,
} from "@/lib/homepage-feedback";

const empty = (): FeedbackPost => ({ name: "", role: "talent", stars: 5, quote: "" });

export function HomepageFeedbackEditor({ initial }: { initial: FeedbackPost[] }) {
  const [posts, setPosts] = useState<FeedbackPost[]>(initial.length ? initial : DEFAULT_FEEDBACK);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function update(index: number, patch: Partial<FeedbackPost>) {
    setPosts((current) => current.map((post, postIndex) => postIndex === index ? { ...post, ...patch } : post));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const prepared = posts.filter((post) => post.name.trim() || post.quote.trim());
    const inspected = inspectFeedbackPosts(prepared);
    if ("error" in inspected) {
      setError(inspected.error);
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/admin/homepage-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ posts: inspected.posts }),
      });
      const result = await response.json() as { posts?: FeedbackPost[]; error?: string };
      if (!response.ok || !result.posts) throw new Error(result.error || "Could not save the posts.");
      setPosts(result.posts.length ? result.posts : DEFAULT_FEEDBACK);
      setMessage(result.posts.length ? "Feedback posts saved. They replace the examples on the homepage." : "Saved posts cleared. The homepage is showing the examples again.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the posts.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-3" onSubmit={save}>
      {posts.map((post, index) => (
        <fieldset key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem_6rem]">
            <label className="text-sm">Name
              <input className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3" maxLength={FEEDBACK_NAME_MAX} value={post.name} onChange={(event) => update(index, { name: event.target.value })} />
            </label>
            <label className="text-sm">Role
              <select className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3" value={post.role} onChange={(event) => update(index, { role: event.target.value === "business" ? "business" : "talent" })}>
                <option value="talent">Talent</option>
                <option value="business">Business</option>
              </select>
            </label>
            <label className="text-sm">Stars
              <select className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3" value={post.stars} onChange={(event) => update(index, { stars: Number(event.target.value) })}>
                {[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star}</option>)}
              </select>
            </label>
          </div>
          <label className="text-sm">Quote
            <textarea className="theme-input mt-1 min-h-20 w-full rounded-xl border px-3 py-2" maxLength={FEEDBACK_QUOTE_MAX} value={post.quote} onChange={(event) => update(index, { quote: event.target.value })} />
          </label>
          <button type="button" className="button-ghost min-h-10 w-fit rounded-full px-3 text-sm" onClick={() => setPosts((current) => current.filter((_, postIndex) => postIndex !== index))}>Remove</button>
        </fieldset>
      ))}
      {posts.length < FEEDBACK_LIMIT ? (
        <button type="button" className="button-ghost min-h-11 rounded-full px-4 text-sm" onClick={() => setPosts((current) => [...current, empty()])}>Add a post</button>
      ) : null}
      {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
      {message ? <p role="status" className="text-sm text-emerald-800">{message}</p> : null}
      <button type="submit" className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" disabled={busy}>{busy ? "Saving" : "Save feedback"}</button>
    </form>
  );
}
