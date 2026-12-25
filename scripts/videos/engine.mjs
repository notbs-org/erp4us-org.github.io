// Records a scene once in the real Workspace and renders it to any format.
// The browser supplies still frames; pointer, camera and captions are drawn
// afterwards from a timeline, so they stay smooth on a slow machine.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const WIDTH = 1536;
export const HEIGHT = 864;
const FPS = 30;
const SLOW = 0.25; // animations run slower while recording, frames are timed back
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Recorder {
  constructor(page, dir) {
    Object.assign(this, { page, dir, now: 0, count: 0 });
    this.frames = [];
    this.moves = [{ t: 0, end: 0, x: WIDTH * 0.62, y: HEIGHT * 0.7 }];
    this.cameras = [{ t: 0, end: 0, box: null }];
    this.clicks = [];
    this.captions = [];
    this.marks = [];
    this.files = [];
  }
  async start() {
    await mkdir(this.dir, { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    await this.cdp.send("Animation.enable");
    await this.cdp.send("Animation.setPlaybackRate", { playbackRate: SLOW });
    // A blinking caret would never let the screen come to rest.
    await this.page.addStyleTag({
      content: "* { caret-color: transparent !important; }",
    });
    await this.page.mouse.move(this.moves[0].x, this.moves[0].y);
    await this.shot();
  }
  async shot() {
    const { data } = await this.cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 93,
      clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1.5 },
    });
    const last = this.frames.at(-1);
    if (last?.data === data) return false;
    const file = join(this.dir, `${String(this.count++).padStart(5, "0")}.jpg`);
    await writeFile(file, Buffer.from(data, "base64"));
    if (last) delete last.data;
    this.frames.push({ t: this.now, file, data });
    return true;
  }
  /** Follow the screen until it stays still and the network is quiet. */
  async settle(min = 250) {
    const started = this.now;
    let still = 0;
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const before = Date.now();
      const changed = await this.shot();
      this.now += (Date.now() - before) * SLOW;
      const busy = await this.page
        .locator('[aria-busy="true"]:visible, .animate-pulse:visible')
        .count();
      still = changed || busy ? 0 : still + 1;
      if (still === 4) await this.page.waitForLoadState("networkidle");
      if (still >= 8) break;
    }
    this.now = Math.max(this.now, started + min);
  }
  async box(target) {
    await target.waitFor();
    return target.boundingBox();
  }
  /** Calm pointer movement; the duration follows the distance. */
  async move(target, at = {}) {
    const box = await this.box(target);
    const x = box.x + (at.x ?? box.width / 2);
    const y = box.y + (at.y ?? box.height / 2);
    const from = this.moves.at(-1);
    const duration = clamp(Math.hypot(x - from.x, y - from.y) * 1.3, 350, 1000);
    this.follow(x, y, duration);
    this.moves.push({ t: this.now, end: this.now + duration, x, y });
    this.now += duration;
    await this.page.mouse.move(x, y);
    await this.shot();
    this.now += 120;
  }
  async click(target, { at, after = 700 } = {}) {
    await target.scrollIntoViewIfNeeded();
    await this.move(target, at);
    this.clicks.push(this.now);
    await this.page.mouse.down();
    await this.page.mouse.up();
    await this.settle(after);
  }
  async type(text, { delay = 65 } = {}) {
    for (const char of text) {
      await this.page.keyboard.type(char);
      await this.shot();
      this.now += delay * (char === " " ? 1.5 : 1);
    }
    await this.settle(200);
  }
  async fill(target, text, options) {
    await this.click(target, { after: 150 });
    await this.page.keyboard.press("ControlOrMeta+A");
    await this.type(text, options);
  }
  /** Native menus do not show in a screenshot: set the value with a click. */
  async choose(target, label) {
    await target.scrollIntoViewIfNeeded();
    await this.move(target);
    this.clicks.push(this.now);
    this.now += 300;
    await target.selectOption({ label });
    await this.settle(600);
  }
  async press(key, after = 500) {
    await this.page.keyboard.press(key);
    await this.settle(after);
  }
  /** Scroll the page so that the target sits at `top` pixels. */
  async scroll(target, top = 200) {
    const box = await this.box(target);
    const distance = box.y - top;
    const steps = 28;
    let done = 0;
    for (let i = 1; i <= steps; i++) {
      const next = Math.round(ease(i / steps) * distance);
      await target.evaluate((node, by) => {
        let area = node.parentElement;
        while (
          area &&
          !(
            area.scrollHeight > area.clientHeight + 1 &&
            /auto|scroll/.test(getComputedStyle(area).overflowY)
          )
        )
          area = area.parentElement;
        (area ?? document.scrollingElement).scrollBy({
          top: by,
          behavior: "instant",
        });
      }, next - done);
      done = next;
      await this.shot();
      this.now += 34;
    }
    await this.settle(200);
  }
  /** Drop a file; the pointer carries its name. */
  async drop(target, file) {
    this.files.push({ t: this.now, name: file.name });
    const transfer = await this.page.evaluateHandle(
      ({ name, mimeType, base64 }) => {
        const data = new DataTransfer();
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        data.items.add(new File([bytes], name, { type: mimeType }));
        return data;
      },
      {
        name: file.name,
        mimeType: file.mimeType,
        base64: file.buffer.toString("base64"),
      },
    );
    await this.move(target);
    for (const type of ["dragenter", "dragover"])
      await target.dispatchEvent(type, { dataTransfer: transfer });
    await this.settle(700);
    this.files.at(-1).end = this.now;
    await target.dispatchEvent("drop", { dataTransfer: transfer });
    await this.settle(600);
  }
  /** A new caption waits until the last one could be read. */
  caption(text) {
    const last = this.captions.at(-1);
    if (last)
      this.now = Math.max(this.now, last.t + 900 + last.text.length * 45);
    this.captions.push({ t: this.now, text });
  }
  pause(ms) {
    this.now += ms;
  }
  /** Move a zoomed view along when the pointer is about to leave it. */
  follow(x, y, duration) {
    const { box } = this.cameras.at(-1);
    if (!box) return;
    const shift = (at, from, size) =>
      Math.min(0, at - from - 70) + Math.max(0, at - from - size + 70);
    const moved = {
      ...box,
      x: box.x + shift(x, box.x, box.width),
      y: box.y + shift(y, box.y, box.height),
    };
    if (moved.x !== box.x || moved.y !== box.y)
      this.cameras.push({
        t: this.now,
        end: this.now + Math.max(duration, 700),
        box: moved,
      });
  }
  /** Zoom to an element or area, or back to the whole window without one. */
  async zoom(target, pad = 60) {
    let box = null;
    if (target && !target.boundingBox) box = target;
    else if (target) {
      const b = await this.box(target);
      box = {
        x: b.x - pad,
        y: b.y - pad,
        width: b.width + 2 * pad,
        height: b.height + 2 * pad,
      };
    }
    this.cameras.push({ t: this.now, end: this.now + 900, box });
    this.now += 900;
  }
  /** Point at an element and outline it. */
  async mark(target, ms = 1800, pad = 6) {
    await this.move(target);
    const b = await this.box(target);
    this.marks.push({
      t: this.now,
      end: this.now + ms,
      x: b.x - pad,
      y: b.y - pad,
      width: b.width + 2 * pad,
      height: b.height + 2 * pad,
    });
    this.now += ms;
  }
  finish() {
    delete this.frames.at(-1).data;
    const { poster, frames, moves, cameras, clicks, captions, marks, files } =
      this;
    return {
      length: this.now,
      poster,
      frames,
      moves,
      cameras,
      clicks,
      captions,
      marks,
      files,
    };
  }
}

const FORMATS = {
  wide: { width: 1920, height: 1080, view: [1728, 972], widest: WIDTH },
  // The social format shows a part of the window and follows the action.
  tall: { width: 1080, height: 1350, view: [1080, 900], widest: 860 },
};
const TITLE = 2200;
const END = 4500;
const FADE = 350;

function stateAt(timeline, t, format) {
  const { view, widest } = FORMATS[format];
  const last = (list) => list.findLast((item) => item.t <= t);
  const progress = (item) =>
    ease(clamp((t - item.t) / (item.end - item.t || 1), 0, 1));
  const move = last(timeline.moves);
  const before = timeline.moves[timeline.moves.indexOf(move) - 1] ?? move;
  const p = progress(move);
  const pointer = {
    x: before.x + (move.x - before.x) * p,
    y: before.y + (move.y - before.y) * p,
  };
  const frameOf = (box, focus) => {
    const least = view[0] / widest;
    const scale = box
      ? clamp(Math.min(view[0] / box.width, view[1] / box.height), least, 1.8)
      : least;
    const half = [view[0] / scale / 2, view[1] / scale / 2];
    const middle = box
      ? [box.x + box.width / 2, box.y + box.height / 2]
      : focus;
    // In a box larger than the view, the view follows the pointer.
    for (const [axis, side] of [
      ["x", "width"],
      ["y", "height"],
    ]) {
      const i = axis === "x" ? 0 : 1;
      if (box && box[side] > 2 * half[i])
        middle[i] = clamp(
          focus[i],
          box[axis] + half[i],
          box[axis] + box[side] - half[i],
        );
    }
    return {
      scale,
      x: clamp(middle[0], half[0], WIDTH - half[0]),
      y: clamp(middle[1], half[1], HEIGHT - half[1]),
    };
  };
  const camera = last(timeline.cameras);
  const former =
    timeline.cameras[timeline.cameras.indexOf(camera) - 1] ?? camera;
  // Without a zoom target the view follows where the pointer is heading.
  const focus = [
    before.x + (move.x - before.x) * p,
    before.y + (move.y - before.y) * p,
  ];
  const a = frameOf(former.box, focus);
  const b = frameOf(camera.box, focus);
  const c = progress(camera);
  const mix = (from, to) => from + (to - from) * c;
  const caption = last(timeline.captions);
  const nextCaption = timeline.captions[timeline.captions.indexOf(caption) + 1];
  const mark = timeline.marks.find((m) => m.t <= t && t <= m.end);
  const clicked = timeline.clicks.findLast((c) => c <= t);
  const file = timeline.files.find((f) => f.t <= t && t <= f.end);
  return {
    frame: last(timeline.frames).url,
    pointer,
    camera: {
      scale: mix(a.scale, b.scale),
      x: mix(a.x, b.x),
      y: mix(a.y, b.y),
    },
    click:
      clicked !== undefined && t - clicked < 450 ? (t - clicked) / 450 : null,
    file: file?.name ?? null,
    mark: mark
      ? {
          ...mark,
          opacity: clamp(Math.min(t - mark.t, mark.end - t) / 250, 0, 1),
        }
      : null,
    caption: caption
      ? {
          text: caption.text,
          opacity: clamp(
            Math.min(t - caption.t, (nextCaption?.t ?? Infinity) - t) / 180,
            0,
            1,
          ),
        }
      : { text: "", opacity: 0 },
  };
}

/** Render one recorded timeline. Returns the length in seconds. */
export async function render(
  browser,
  timeline,
  { format, logo, title, note, end: closing, out },
) {
  const { width, height } = FORMATS[format];
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(new URL("./stage.html", import.meta.url).href);
  await page.evaluate((options) => setup(options), {
    format,
    logo: pathToFileURL(logo).href,
    width: WIDTH,
    height: HEIGHT,
  });
  for (const frame of timeline.frames)
    frame.url = pathToFileURL(frame.file).href;
  const preview = timeline.frames.findLast(
    (frame) => frame.t <= (timeline.poster ?? 0),
  ).url;
  const total = TITLE + timeline.length + END;
  const encoder = spawn(
    "ffmpeg",
    // prettier-ignore
    ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
      "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", "32", "-pix_fmt", "yuv420p",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-movflags", "+faststart", "-map_metadata", "-1", `${out}.mp4`],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const closed = once(encoder, "close");
  let key;
  let buffer;
  for (let i = 0; i < (total / 1000) * FPS; i++) {
    const at = (i / FPS) * 1000;
    const t = clamp(at - TITLE, 0, timeline.length - 1);
    const state = stateAt(timeline, t, format);
    if (at < TITLE + FADE)
      state.card = {
        kind: "title",
        title,
        note,
        preview,
        opacity: clamp((TITLE + FADE - at) / FADE, 0, 1),
      };
    const end = at - TITLE - timeline.length;
    if (end > -FADE)
      state.card = {
        kind: "end",
        title: closing.title,
        url: closing.url,
        note: closing.note,
        opacity: clamp((end + FADE) / FADE, 0, 1),
      };
    // A fully opaque card hides the rest, which then need not change the frame.
    const next = JSON.stringify(state.card?.opacity === 1 ? state.card : state);
    if (next !== key) {
      key = next;
      await page.evaluate((s) => draw(s), state);
      buffer = await page.screenshot({ type: "jpeg", quality: 96 });
      if (i === 0) await page.screenshot({ path: `${out}.png` });
    }
    if (!encoder.stdin.write(buffer)) await once(encoder.stdin, "drain");
  }
  encoder.stdin.end();
  const [code] = await closed;
  if (code) throw Error(`ffmpeg exited with ${code}`);
  await context.close();
  return total / 1000;
}
