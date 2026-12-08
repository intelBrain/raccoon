import type { FeedbackPost } from "@/lib/homepage-feedback";
import { RunningCards } from "@/components/running-cards";

function Stars({ value }: { value: number }) {
  return (
    <span className="feedback-stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} viewBox="0 0 20 20" className={star <= value ? "feedback-star is-on" : "feedback-star"} aria-hidden="true">
          <path d="M10 2.2 12.4 7.3l5.5.5-4.2 3.6 1.3 5.4L10 14.1 4.9 16.8l1.3-5.4L2 7.8l5.5-.5L10 2.2z" />
        </svg>
      ))}
    </span>
  );
}

export function HomepageFeedback({ posts }: { posts: FeedbackPost[] }) {
  return (
    <section className="home-feedback" aria-labelledby="home-feedback-title">
      <div className="home-feedback-intro">
        <h2 id="home-feedback-title">What fellow raccoons say about us</h2>
      </div>
      <RunningCards label="What fellow raccoons say about us" seconds={Math.max(42, posts.length * 8)}>
        {posts.map((post) => (
          <figure key={`${post.name}-${post.quote}`} className="feedback-card">
            <Stars value={post.stars} />
            <blockquote>{post.quote}</blockquote>
            <figcaption>
              <span className="feedback-name">{post.name}</span>
              <span className="feedback-role">{post.role === "business" ? "Business" : "Talent"}</span>
            </figcaption>
          </figure>
        ))}
      </RunningCards>
    </section>
  );
}
