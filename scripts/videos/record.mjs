// Records the how-to videos from a running installation with demo data.
//   node scripts/videos/record.mjs --out DIR [--lang de,en] [--scene a,b] [--format wide,tall]
// Settings and the way to start such an installation: README.md, "How-to videos".
import { execFile } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { HEIGHT, Recorder, WIDTH, render } from "./engine.mjs";
import { scenes, words } from "./scenes.mjs";
import { launch, signIn } from "./session.mjs";

const run = promisify(execFile);
const { values } = parseArgs({
  options: {
    out: { type: "string" },
    lang: { type: "string", default: "de,en" },
    scene: { type: "string", default: Object.keys(scenes).join() },
    format: { type: "string", default: "wide,tall" },
  },
});
const out = resolve(values.out);
// `--format=` records without rendering and keeps the frames, to try a scene.
const formats = values.format.split(",").filter(Boolean);
// Titles, lengths and captions; the website shows them as text next to the video.
const listFile = join(out, "videos.json");
const list = JSON.parse(await readFile(listFile, "utf8").catch(() => "{}"));
const logo = fileURLToPath(
  new URL("../../public/brand/lockup-dark.svg", import.meta.url),
);
const browser = await launch();

for (const lang of values.lang.split(",")) {
  const text = words[lang];
  const { page, context, open } = await signIn(browser, lang, {
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1.5,
  });

  for (const id of values.scene.split(",")) {
    const scene = scenes[id];
    const frames = join(out, ".frames", `${id}-${lang}`);
    await rm(frames, { recursive: true, force: true });
    await open("/");
    const stage = {
      page,
      lang,
      open,
      name: (role, de, en = de, exact = true) =>
        page
          .getByRole(role, { name: lang === "de" ? de : en, exact })
          .filter({ visible: true })
          .first(),
    };
    await scene.prepare?.(stage);
    const recorder = new Recorder(page, frames);
    await recorder.start();
    await scene.play(recorder, stage, (de, en) =>
      recorder.caption(lang === "de" ? de : en),
    );
    const timeline = recorder.finish();
    await writeFile(join(frames, "timeline.json"), JSON.stringify(timeline));

    for (const format of formats) {
      const target = join(out, format);
      await mkdir(target, { recursive: true });
      const file = join(target, `${id}-${lang}`);
      const seconds = await render(browser, timeline, {
        format,
        logo,
        title: scene.title[lang],
        note: text.note,
        end: text.end,
        out: file,
      });
      // The poster of the website; the PNG beside it is the full-size title card.
      // prettier-ignore
      await run("ffmpeg", ["-y", "-loglevel", "error", "-i", `${file}.png`, "-vf", "scale=960:-1", "-quality", "80", `${file}.webp`]);
      list[id] = {
        ...list[id],
        [lang]: {
          title: scene.title[lang],
          seconds: Math.round(seconds),
          steps: timeline.captions.map(({ text }) => text),
        },
      };
      const ordered = ["setup", "update", ...Object.keys(scenes)]
        .filter((key) => list[key])
        .map((key) => [key, list[key]]);
      await writeFile(
        listFile,
        `${JSON.stringify(Object.fromEntries(ordered), null, 2)}\n`,
      );
      const { size } = await stat(`${file}.mp4`);
      console.log(
        `${format}/${id}-${lang}.mp4 ${seconds.toFixed(0)} s, ${(size / 1e6).toFixed(2)} MB`,
      );
    }
    if (formats.length) await rm(frames, { recursive: true, force: true });
  }
  await context.close();
}
await browser.close();
