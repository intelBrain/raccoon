"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_HOMEPAGE_HEADER,
  DEFAULT_HOMEPAGE_HEADER_ALIGNMENT,
  DEFAULT_HOMEPAGE_HEADER_COLOR,
  DEFAULT_HOMEPAGE_HEADER_SIZE,
  DEFAULT_HOMEPAGE_HEADER_STYLE,
  DEFAULT_HOMEPAGE_HEADER_TEXT_MOTION,
  homepageHeaderColorHex,
  type HomepageHeaderAlignment,
  type HomepageHeaderColor,
  type HomepageHeaderMotion,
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
  color = DEFAULT_HOMEPAGE_HEADER_COLOR,
  motion = DEFAULT_HOMEPAGE_HEADER_TEXT_MOTION,
  tag = "h1",
  variant = "heading",
}: {
  text: string;
  style?: HomepageHeaderStyle;
  size?: HomepageHeaderSize;
  alignment?: HomepageHeaderAlignment;
  color?: HomepageHeaderColor;
  motion?: HomepageHeaderMotion;
  tag?: "h1" | "h2" | "span";
  variant?: "heading" | "promise";
}) {
  const headingRef = useRef<HTMLElement | null>(null);
  const still = motion !== "playing";
  const [settled, setSettled] = useState(still);
  const source = text.trim() || DEFAULT_HOMEPAGE_HEADER;
  const words = source.split(/\s+/).filter(Boolean);

  useEffect(() => {
    if (motion !== "playing") {
      setSettled(true);
      return;
    }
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
  }, [source, words.length, still]);

  const heading = variant === "heading";
  const className = [
    "hero-heading",
    heading ? "hero-heading-markup mt-5 w-full font-semibold leading-[1.12] tracking-[-0.045em]" : "hero-promise-line",
    heading ? headingSizeClass(size) : "",
    heading ? headingAlignClass(alignment) : "",
    style === "italic" ? "hero-heading-italic" : "",
    still ? "hero-heading-still" : "",
    settled ? "hero-heading-settled" : "",
  ].filter(Boolean).join(" ");
  const wordsNode = words.map((word, index) => (
    <span key={`${index}-${word}`} className="hero-word">{index > 0 ? " " : null}<span className={`hero-converge-word hero-from-${ORIGINS[index % ORIGINS.length]}`} style={{ animationDelay: `${Math.min(index, 6) * 24}ms` }}>{word}</span></span>
  ));
  const textColor = { color: homepageHeaderColorHex(color) };
  if (tag === "span") {
    return (
      <span ref={(node) => { headingRef.current = node; }} className={className} style={textColor}>
        {wordsNode}
      </span>
    );
  }
  const HeadingTag = tag;
  return (
    <HeadingTag ref={(node) => { headingRef.current = node; }} className={className} style={textColor}>
      {wordsNode}
    </HeadingTag>
  );
}
