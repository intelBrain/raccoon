"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_HOMEPAGE_HEADER_PHOTO_MOTION,
  type HomepageHeaderMotion,
} from "@/lib/homepage-header";

export const HERO_PHOTOS = Array.from({ length: 20 }, (_, index) => `/hero/hero-${String(index + 1).padStart(2, "0")}.jpg`);

const SLIDE_MS = 6000;
const FADE_MS = 680;

function preload(src: string) {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
}

export function HeroScene({
  motion = DEFAULT_HOMEPAGE_HEADER_PHOTO_MOTION,
  photos,
}: {
  motion?: HomepageHeaderMotion;
  photos?: string[];
}) {
  const frames = photos && photos.length > 0 ? photos : HERO_PHOTOS;
  const framesKey = frames.join("\n");
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const indexRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [reduce, setReduce] = useState(false);
  const still = motion !== "playing" || reduce || frames.length < 2;
  const active = still ? 0 : index % frames.length;
  const sliding = !still && previous !== null && previous !== active && frames[previous] !== undefined;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    indexRef.current = 0;
    setIndex(0);
    setPrevious(null);
  }, [framesKey, still]);

  useEffect(() => {
    if (still) return;
    const warm = window.setTimeout(() => {
      const upcoming = framesRef.current[1];
      if (upcoming) preload(upcoming);
    }, 450);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const list = framesRef.current;
      if (list.length < 2) return;
      const current = indexRef.current % list.length;
      const next = (current + 1) % list.length;
      indexRef.current = next;
      setPrevious(current);
      setIndex(next);
      const upcoming = list[(next + 1) % list.length];
      if (upcoming) preload(upcoming);
    }, SLIDE_MS);
    return () => {
      window.clearTimeout(warm);
      window.clearInterval(timer);
    };
  }, [still, framesKey]);

  useEffect(() => {
    if (previous === null) return;
    const clear = window.setTimeout(() => setPrevious(null), FADE_MS);
    return () => window.clearTimeout(clear);
  }, [previous]);

  const currentSrc = frames[active] ?? frames[0];

  return (
    <div className={still ? "hero-scene hero-scene-still" : "hero-scene"} aria-hidden="true">
      <div className="hero-stage">
        {sliding && previous !== null ? (
          <img
            key={`leave-${frames[previous]}`}
            className="hero-photo is-leaving"
            src={frames[previous]}
            alt=""
            width={1600}
            height={900}
            decoding="async"
          />
        ) : null}
        <img
          key={currentSrc}
          className={sliding ? "hero-photo is-current" : "hero-photo"}
          src={currentSrc}
          alt=""
          width={1600}
          height={900}
          decoding="async"
          fetchPriority={active === 0 ? "high" : "auto"}
        />
      </div>
      <span className="hero-veil" />
    </div>
  );
}
