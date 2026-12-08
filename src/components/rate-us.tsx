"use client";

import { useEffect, useState } from "react";
import { RATE_QUOTE_MAX, ratingNeedsConcern } from "@/lib/rate-us";

export function RateUs({
  posted,
  stars,
  serviceEmail,
  supportEmail,
}: {
  posted: boolean;
  stars: number | null;
  serviceEmail: string;
  supportEmail: string;
}) {
  const [rating, setRating] = useState(stars ?? 5);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(posted);
  const [savedStars, setSavedStars] = useState(stars);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const concern = done && savedStars !== null && ratingNeedsConcern(savedStars);

  useEffect(() => {
    if (!concern) return;
    console.info(`Thank you for partnering with Raccoon. Share a complaint with ${serviceEmail} or ${supportEmail}.`);
  }, [concern, serviceEmail, supportEmail]);

  async function postRating() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stars: rating, quote: comment }),
      });
      const result = await response.json() as { stars?: number; error?: string };
      if (!response.ok || typeof result.stars !== "number") throw new Error(result.error || "Could not post that rating.");
      setSavedStars(result.stars);
      setDone(true);
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : "Could not post that rating.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rate-us" aria-labelledby="rate-us-title">
      <div>
        <h2 id="rate-us-title">Rate us</h2>
        <p>A comment and a star rating.</p>
      </div>
      {done ? (
        <div className="rate-us-thanks" role="status">
          <p>Thank you for partnering with Raccoon.</p>
          {concern ? (
            <p>
              Share a complaint with <a href={`mailto:${serviceEmail}`}>{serviceEmail}</a> or <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.
            </p>
          ) : null}
        </div>
      ) : (
        <form
          className="rate-us-form"
          onSubmit={(event) => {
            event.preventDefault();
            void postRating();
          }}
        >
          <div className="rate-stars" role="radiogroup" aria-label="Star rating, 5 is highest">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                className={star <= rating ? "rate-star is-on" : "rate-star"}
                aria-checked={star === rating}
                role="radio"
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                onClick={() => setRating(star)}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.2 12.4 7.3l5.5.5-4.2 3.6 1.3 5.4L10 14.1 4.9 16.8l1.3-5.4L2 7.8l5.5-.5L10 2.2z" /></svg>
              </button>
            ))}
          </div>
          <label>
            <span>Comment</span>
            <textarea
              value={comment}
              maxLength={RATE_QUOTE_MAX}
              rows={3}
              required
              placeholder="What should we know?"
              onChange={(event) => setComment(event.target.value)}
            />
          </label>
          {error ? <p className="rate-us-error" role="alert">{error}</p> : null}
          <button type="submit" className="button-primary rate-us-post" disabled={busy}>{busy ? "Posting" : "Post"}</button>
        </form>
      )}
    </section>
  );
}
