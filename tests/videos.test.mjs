import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import test from "node:test";

const folder = new URL("../public/videos/", import.meta.url);

test("every video has both languages, a poster and a small file", async () => {
  const videos = JSON.parse(
    await readFile(new URL("../src/videos.json", import.meta.url), "utf8"),
  );
  const expected = [];
  for (const [id, languages] of Object.entries(videos))
    for (const lang of ["de", "en"]) {
      const { title, seconds, steps } = languages[lang];
      assert.ok(title && seconds <= 75 && steps.length, `${id}-${lang}`);
      expected.push(`${id}-${lang}.mp4`, `${id}-${lang}.webp`);
    }
  assert.deepEqual((await readdir(folder)).sort(), expected.sort());
  for (const name of expected)
    assert.ok((await stat(new URL(name, folder))).size <= 2_000_000, name);
});
