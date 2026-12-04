"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_HOMEPAGE_HEADER,
  DEFAULT_HOMEPAGE_HEADER_ALIGNMENT,
  DEFAULT_HOMEPAGE_HEADER_SIZE,
  DEFAULT_HOMEPAGE_HEADER_STYLE,
  type HomepageHeaderAlignment,
  type HomepageHeaderSize,
  type HomepageHeaderStyle,
} from "@/lib/homepage-header";

const ORIGINS = [
  "left",
  "top",
  "right",
  "bottom",
  "corner-tr",
  "corner-tl",
  "corner-bl",
  "corner-br",
] as const;

function headingSizeClass(size: HomepageHeaderSize) {
  if (size === "small") return "hero-heading-size-small";
  if (size === "large") return "hero-heading-size-large";
  if (size === "extra-large") return "hero-heading-size-extra-large";
  return "hero-heading-size-medium";
}

function headingAlignClass(alignment: HomepageHeaderAlignment) {
  if (alignment === "center") return "hero-heading-align-center";
  if (alignment === "right") return "hero-heading-align-right";
  return "hero-heading-align-left";
}

export function HeroHeading({
  text,
  style = DEFAULT_HOMEPAGE_HEADER_STYLE,
  size = DEFAULT_HOMEPAGE_HEADER_SIZE,
  alignment = DEFAULT_HOMEPAGE_HEADER_ALIGNMENT,
  tag = "h1",
}: {
  text: string;
  style?: HomepageHeaderStyle;
  size?: HomepageHeaderSize;
  alignment?: HomepageHeaderAlignment;
  tag?: "h1" | "h2";
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [settled, setSettled] = useState(false);
  const source = text.trim() || DEFAULT_HOMEPAGE_HEADER;
  const words = source.split(/\s+/).filter(Boolean);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) {
      setSettled(true);
      return;
    }

    setSettled(false);
    const heading = headingRef.current;
    let remaining = words.length;
    const finish = () => setSettled(true);
    const onEnd = (event: AnimationEvent) => {
      if (event.animationName !== "hero-converge-in") return;
      remaining -= 1;
      if (remaining <= 0) finish();
    };
    heading?.addEventListener("animationend", onEnd);
    const timer = window.setTimeout(finish, 720);
    window.addEventListener("pointerdown", finish, { once: true });
    return () => {
      heading?.removeEventListener("animationend", onEnd);
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", finish);
    };
  }, [source, words.length]);

  const Tag = tag;
  return (
    <Tag
      ref={headingRef}
      className={[
        "hero-heading mt-5 w-full font-semibold leading-[1.12] tracking-[-0.045em]",
        headingSizeClass(size),
        headingAlignClass(alignment),
        style === "italic" ? "hero-heading-italic" : "",
        settled ? "hero-heading-settled" : "",
      ].filter(Boolean).join(" ")}
    >
      {words.map((word, index) => (
        <span key={`${index}-${word}`} className="hero-word">{index > 0 ? " " : null}<span className={`hero-converge-word hero-from-${ORIGINS[index % ORIGINS.length]}`} style={{ animationDelay: `${Math.min(index, 6) * 24}ms` }}>{word}</span></span>
      ))}
    </Tag>
  );
}
