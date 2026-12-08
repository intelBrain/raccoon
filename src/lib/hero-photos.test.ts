import assert from "node:assert/strict";
import test from "node:test";
import { inspectHeroPhoto, MAX_HERO_PHOTO_BYTES } from "./hero-photo-files.ts";
import { heroPlaylist } from "./hero-photos.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x00, 0x00, 0x00, 0x00]), Buffer.from("WEBP")]);

test("hero photos accept jpeg, png, and webp signatures only", () => {
  assert.equal(inspectHeroPhoto("city.JPG", "image/jpeg", JPEG.length, JPEG), "image/jpeg");
  assert.equal(inspectHeroPhoto("city.png", "image/png", PNG.length, PNG), "image/png");
  assert.equal(inspectHeroPhoto("city.webp", "image/webp", WEBP.length, WEBP), "image/webp");
  assert.throws(() => inspectHeroPhoto("city.gif", "image/gif", JPEG.length, JPEG), /JPEG, PNG, or WebP/);
  assert.throws(() => inspectHeroPhoto("city.png", "image/jpeg", PNG.length, PNG), /does not match its extension/);
  assert.throws(() => inspectHeroPhoto("city.jpg", "image/jpeg", JPEG.length, Buffer.from("not a photo")), /do not match/);
  assert.throws(() => inspectHeroPhoto("city.webp", "image/webp", WEBP.length, Buffer.from("RIFF0000NOPE")), /do not match/);
  const huge = Buffer.concat([JPEG, Buffer.alloc(MAX_HERO_PHOTO_BYTES)]);
  assert.throws(() => inspectHeroPhoto("city.jpg", "image/jpeg", huge.length, huge), /4 MB/);
});

test("added photos join the playing set and removed photos leave it", () => {
  const defaults = heroPlaylist([], []);
  assert.equal(defaults.length, 20);
  assert.equal(defaults[0]?.src, "/hero/hero-01.jpg");
  assert.equal(defaults[19]?.src, "/hero/hero-20.jpg");
  assert.equal(defaults.every((slide) => slide.builtin), true);

  const withoutSecond = heroPlaylist([{ builtinKey: "hero-02" }], []);
  assert.equal(withoutSecond.length, 19);
  assert.equal(withoutSecond.some((slide) => slide.src.endsWith("hero-02.jpg")), false);

  const joined = heroPlaylist([], [{ id: "ckaddedphoto00000000000001" }]);
  assert.equal(joined.length, 21);
  assert.equal(joined[20]?.src, "/api/hero-photos/ckaddedphoto00000000000001");
  assert.equal(joined[20]?.builtin, false);
  assert.equal(joined[0]?.src, "/hero/hero-01.jpg");
});
