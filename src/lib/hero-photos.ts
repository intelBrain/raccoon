export const BUILTIN_HERO_KEYS = Array.from({ length: 20 }, (_, index) => `hero-${String(index + 1).padStart(2, "0")}`);

export const BUILTIN_HERO_SOURCES = BUILTIN_HERO_KEYS.map((key) => `/hero/${key}.jpg`);

const BUILTIN_HERO_KEY_SET = new Set(BUILTIN_HERO_KEYS);

export type HeroSlide = {
  id: string;
  src: string;
  label: string;
  builtin: boolean;
};

export type HiddenHeroPhoto = {
  id: string;
  label: string;
};

export function isBuiltinHeroKey(value: string) {
  return BUILTIN_HERO_KEY_SET.has(value);
}

export function heroPlaylist(hides: { builtinKey: string }[], uploads: { id: string }[]) {
  const hidden = new Set(hides.map((item) => item.builtinKey));
  const slides: HeroSlide[] = [];
  for (const key of BUILTIN_HERO_KEYS) {
    if (hidden.has(key)) continue;
    slides.push({
      id: `builtin-${key}`,
      src: `/hero/${key}.jpg`,
      label: `Built-in photo ${key.slice(-2)}`,
      builtin: true,
    });
  }
  for (const upload of uploads) {
    slides.push({
      id: upload.id,
      src: `/api/hero-photos/${upload.id}`,
      label: "Added photo",
      builtin: false,
    });
  }
  return slides;
}
