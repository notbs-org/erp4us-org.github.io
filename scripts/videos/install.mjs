// Records the two videos that need an installation of their own, not demo data:
//   node scripts/videos/install.mjs --out DIR --scene setup --lang de   (empty installation)
//   node scripts/videos/install.mjs --out DIR --scene update --lang de  (a newer release is waiting)
// The administrator has already replaced the first password. Settings: README.md.
import { execFile } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { HEIGHT, Recorder, WIDTH, render } from "./engine.mjs";
import { words } from "./scenes.mjs";
import { launch } from "./session.mjs";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    lang: { type: "string", default: "de" },
    scene: { type: "string", default: "setup" },
    format: { type: "string", default: "wide,tall" },
  },
});
const origin = process.env.WORKSPACE_URL || "https://nabs.localhost";
const { lang, scene: id } = values;
const de = lang === "de";
const FORM = { x: 285, y: 60, width: 1100, height: 700 };

const csv = (name, lines) => ({
  name,
  mimeType: "text/csv",
  buffer: Buffer.from(`${lines.join("\n")}\n`),
});
const customers = de
  ? csv("Kunden.csv", [
      "Kundennummer;Firma;Straße;PLZ;Ort",
      "K-100;Beispiel Technik GmbH;Industrieweg 4;70565;Stuttgart",
      "K-101;Muster Apparatebau AG;Hafenstraße 20;20457;Hamburg",
      "K-102;Probe Anlagen GmbH;Ringstraße 7;04109;Leipzig",
    ])
  : csv("Customers.csv", [
      "Customer no;Name;Street;Postal code;City",
      "K-100;Example Technology Ltd;Industry Way 4;70565;Stuttgart",
      "K-101;Sample Apparatus Inc;Harbor Street 20;20457;Hamburg",
      "K-102;Specimen Plants Ltd;Ring Road 7;04109;Leipzig",
    ]);
const articles = de
  ? csv("Artikel.csv", [
      "Artikelnr;Bezeichnung;Preis;Menge",
      "M-100;Montagetisch 1200 mm;890,00;4",
      "M-200;Linearführung 500 mm;149,50;20",
      "M-300;Greifer pneumatisch;326,00;12",
      "M-400;Sicherheitszaun 2 m;210,00;30",
    ])
  : csv("Articles.csv", [
      "SKU;Name;Price;Quantity",
      "M-100;Assembly table 1200 mm;890.00;4",
      "M-200;Linear guide 500 mm;149.50;20",
      "M-300;Pneumatic gripper;326.00;12",
      "M-400;Safety fence 2 m;210.00;30",
    ]);

const terminal = (title) => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; height: 100vh; display: grid; place-items: center; background: #e8edf2; }
  main { width: 790px; height: 520px; border-radius: 12px; overflow: hidden; background: #142131; box-shadow: 0 30px 70px rgb(0 0 0 / .3); }
  header { padding: 12px 18px; background: #20324a; color: #c3d2e0; font: 15px Inter, system-ui, sans-serif; }
  pre { margin: 0; padding: 26px 30px; color: #f4f8fc; font: 15px/1.85 "DejaVu Sans Mono", monospace; white-space: pre-wrap; }
  b { color: #8ae0da; font-weight: 400; } i { color: #9fb2c5; font-style: normal; }
</style><main><header>${title}</header><pre id="out"></pre></main>`;

/** A form in the background may keep redrawing: type without waiting for it. */
async function enter(r, target, text) {
  await target.scrollIntoViewIfNeeded();
  await r.move(target);
  r.clicks.push(r.now);
  await target.click();
  await r.page.keyboard.press("ControlOrMeta+A");
  r.now += 150;
  for (const char of text) {
    await r.page.keyboard.type(char);
    await r.shot();
    r.now += 38;
  }
  r.now += 250;
}
/** Search, wait for the match off camera and take it. */
async function pick(r, target, text) {
  await enter(r, target, text);
  const option = r.page.getByRole("option", { name: text }).first();
  await option.waitFor();
  await r.page.waitForTimeout(300);
  await r.shot();
  r.now += 500;
  await r.move(option);
  r.clicks.push(r.now);
  await option.click();
  await r.page.waitForTimeout(700);
  await r.shot();
  r.now += 600;
}

const scenes = {
  setup: {
    title: {
      de: "In wenigen Minuten eingerichtet",
      en: "Up and running in minutes",
    },
    async play(r, page, caption, signIn) {
      const add = (html) =>
        page.evaluate((text) => {
          document.querySelector("#out").innerHTML += text;
        }, html);
      const command = async (text) => {
        await add("<b>$ </b>");
        for (const char of text) {
          await add(char);
          await r.shot();
          r.now += 45;
        }
        r.pause(350);
      };
      caption(
        "Herunterladen, einrichten, starten. Ein Linux-Rechner mit Docker reicht.",
        "Download, set up, start. A Linux machine with Docker is all it takes.",
      );
      await r.zoom(page.locator("main"), 20);
      const releases = "https://github.com/notbs-org/platform";
      await add(
        `<b>$ </b>git clone ${releases} &amp;&amp; cd platform\n<b>$ </b>curl -fsSLO \\\n  ${releases}/releases/download/nabsctl-latest/nabsctl\n<b>$ </b>sudo install nabsctl /usr/local/bin/\n`,
      );
      await r.settle(1600);
      await command("nabsctl init");
      await add("\n<i>Deployment initialized (production, stable)</i>\n");
      await r.settle(600);
      await command("nabsctl up --profile all");
      await add("\n");
      await r.settle(900);
      await add(
        "<i>Not Another Business System is running at https://nabs.localhost</i>\n",
      );
      await r.settle(1700);

      await signIn();
      r.cameras.push({ t: r.now, end: r.now, box: null });
      await r.settle(300);
      const setup = page.locator("nabs-company-setup");
      caption(
        "Danach führt dich eine kurze Liste durch die Einrichtung.",
        "Then a short list walks you through the setup.",
      );
      r.poster = r.now;
      await r.zoom(setup, 24);
      r.pause(1800);
      const open = async (de_, en_) => {
        const link = setup
          .locator("li")
          .filter({ hasText: de ? de_ : en_ })
          .getByRole("link");
        await link.scrollIntoViewIfNeeded();
        await r.move(link);
        r.clicks.push(r.now);
        await link.click();
        // The camera is on the form before the page appears.
        r.cameras.push({ t: r.now, end: r.now + 700, box: FORM });
        await r.settle(900);
      };
      const field = (de_, en_) =>
        page.getByLabel(de ? de_ : en_, { exact: true });
      const button = (name) =>
        page.getByRole("button", { name }).filter({ visible: true }).last();
      const home = async () => {
        await r.zoom();
        await r.click(page.locator('a[href="/"]').first(), { after: 900 });
      };

      await open("Firmendaten", "Company details");
      caption(
        "Firmendaten einmal eintragen. Sie stehen dann auf jedem Beleg.",
        "Enter your company details once. They appear on every document.",
      );
      await enter(
        r,
        field("Firmenname", "Legal name"),
        de ? "Muster Maschinenbau GmbH" : "Example Machinery Ltd",
      );
      await enter(
        r,
        field("Straße und Hausnummer", "Street and number"),
        de ? "Werkstraße 12" : "Factory Street 12",
      );
      await enter(r, field("PLZ", "Postal code"), "70173");
      await enter(r, field("Ort", "City"), "Stuttgart");
      await r.click(button(de ? "Briefkopf speichern" : /Save letterhead/), {
        after: 1500,
      });
      await home();

      const bring = async (file) => {
        await r.drop(
          page
            .locator("main")
            .getByText(de ? /CSV- oder Excel-Datei/ : /CSV or Excel file/)
            .first(),
          file,
        );
        await r.settle(1500);
      };
      await open("Artikel und Kunden", "Import articles");
      caption(
        "Kunden? Zieh deine Tabelle einfach hinein.",
        "Customers? Just drop your spreadsheet.",
      );
      await bring(customers);
      await r.click(button(de ? /Zeilen importieren/ : /Import \d+ rows/), {
        after: 1200,
      });
      await r.click(button(de ? /Weitere Datei/ : /another file/i), {
        after: 400,
      });
      caption(
        "Artikel, Preise und Bestand kommen aus einer Datei.",
        "Articles, prices and stock come from one file.",
      );
      await bring(articles);
      await r.click(button(de ? /Zeilen importieren/ : /Import \d+ rows/), {
        after: 1000,
      });
      await r.click(
        page
          .getByRole("link", {
            name: de
              ? /Bestand ansehen/
              : /Review and book|stock and book|Check and book/i,
          })
          .filter({ visible: true })
          .last(),
        { after: 900 },
      );
      await r.click(button(de ? /Zeilen buchen/ : /^(Book|Post) \d+/), {
        after: 1200,
      });
      await home();

      caption(
        "Allein unterwegs? Ein Klick. Kollegen lädst du später ein.",
        "On your own? One click. Invite colleagues later.",
      );
      await r.zoom(setup, 24);
      await r.click(button(de ? "Ich arbeite allein" : "I work alone"), {
        after: 900,
      });
      await open("Erstes Angebot", "Write the first");
      caption(
        "Und schon schreibst du dein erstes Angebot.",
        "And you are writing your first quotation.",
      );
      const search = page.getByRole("combobox").filter({ visible: true });
      await pick(r, search.nth(0), de ? "Beispiel" : "Example");
      await pick(r, search.nth(1), "M-100");
      await enter(
        r,
        page
          .getByLabel(de ? /^Stück/ : /^Pieces/)
          .filter({ visible: true })
          .first(),
        "2",
      );
      await page.waitForTimeout(400);
      await r.shot();
      r.now += 1300;
      await r.click(
        page.getByRole("button", {
          name: de ? "Angebot anlegen" : "Create quotation",
          exact: true,
        }),
        { after: 2500 },
      );
      await home();
      await r.zoom(setup, 24);
      caption(
        "Fertig. So leicht wie bei Home Assistant oder Paperless.",
        "Done. As easy as you know it from Home Assistant or Paperless.",
      );
      r.pause(3200);
    },
  },

  update: {
    title: {
      de: "Updates auf Knopfdruck",
      en: "Updates at the push of a button",
    },
    start: "/administration/system",
    async play(r, page, caption) {
      const card = page.locator("nabs-release-update section");
      const button = (de_, en_) =>
        card.getByRole("button", { name: de ? de_ : en_ });
      caption(
        "Eine neue Version ist da. Du siehst sie in der Administration.",
        "A new release is out. You see it in Administration.",
      );
      const { x, y } = await card.boundingBox();
      const CARD = { x: x - 20, y: y - 20, width: 720, height: 420 };
      r.cameras[0].box = CARD;
      await r.settle(500);
      r.pause(1500);
      await r.click(button("Neuerungen", "What’s new"), { after: 2500 });
      caption(
        "Vorher steht da, was sich ändert.",
        "It tells you what will change beforehand.",
      );
      await r.click(button(/^Auf Release/, /^Update to/), { after: 700 });
      r.pause(2500);
      caption(
        "Bestätigen. Den Rest macht das System.",
        "Confirm. The system does the rest.",
      );
      await r.click(button("Update bestätigen", "Confirm update"), {
        after: 300,
      });
      // Everyone but the administrator on this page sees the maintenance view.
      const view = page.getByRole("heading", {
        name: de ? "Wartungsarbeiten laufen" : "Maintenance in progress",
      });
      r.pause(1200);
      await r.zoom();
      await r.click(page.locator('nav a[href="/"], a[href="/"]').first(), {
        after: 200,
      });
      await view.waitFor({ timeout: 60_000 });
      caption(
        "Wartungsfenster: Alle sehen, was gerade passiert. Eingaben bleiben erhalten.",
        "Maintenance window: everyone sees what is happening. Nobody loses their input.",
      );
      await r.zoom({ x: 470, y: 0, width: 640, height: 864 });
      // Minutes pass in seconds: every change on the page is shown for a moment.
      const from = r.now;
      const started = Date.now();
      let told = false;
      let seen = "";
      while (await view.isVisible()) {
        const step = await view
          .locator("xpath=..")
          .innerText({ timeout: 2000 })
          .catch(() => seen);
        await r.shot();
        r.now += step === seen ? 12 : 600;
        seen = step;
        if (!told && r.now - from > 4500) {
          told = true;
          r.poster = r.now;
          caption(
            "Erst die Sicherung, dann Dienst für Dienst neu. Hier im Zeitraffer.",
            "First the backup, then service by service. Shown in fast motion.",
          );
        }
        if (Date.now() - started > 20 * 60_000) throw Error("still updating");
        await page.waitForTimeout(150);
      }
      await page.goto(`${origin}/administration/system`);
      await card
        .getByText(de ? /läuft mit Release/ : /runs release/)
        .waitFor({ timeout: 60_000 });
      caption(
        "Fertig, alle arbeiten weiter. Die Sicherung bleibt für den Fall der Fälle.",
        "Done, everyone carries on. The backup stays, just in case.",
      );
      r.cameras.push({ t: r.now, end: r.now, box: CARD });
      await r.settle(400);
      r.pause(3500);
    },
  },
};

const out = resolve(values.out);
const scene = scenes[id];
const frames = join(out, ".frames", `${id}-${lang}`);
await rm(frames, { recursive: true, force: true });
const browser = await launch();
const context = await browser.newContext({
  locale: words[lang].locale,
  timezoneId: "Europe/Berlin",
  ignoreHTTPSErrors: true,
  bypassCSP: true,
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1.5,
});
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const password = (
  await readFile(process.env.WORKSPACE_PASSWORD_FILE, "utf8")
).trim();
/** The sign-in itself is not part of the film. */
async function signIn(path = "/") {
  await page.goto(origin);
  await page.locator("#username").fill(process.env.WORKSPACE_USER ?? "admin");
  await page.locator("#password").fill(password);
  await page.locator("#kc-login, button[type=submit]").first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/realms/"));
  await page.locator("nabs-company-setup").waitFor();
  if (path !== "/") await page.goto(origin + path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
}
if (scene.start) await signIn(scene.start);
else await page.setContent(terminal(de ? "Terminal" : "Terminal"));
const recorder = new Recorder(page, frames);
await recorder.start();
const caption = (german, english) => recorder.caption(de ? german : english);
try {
  await scene.play(recorder, page, caption, signIn);
} catch (error) {
  await page.screenshot({ path: join(out, "failed.png") });
  throw error;
}
const timeline = recorder.finish();
await writeFile(join(frames, "timeline.json"), JSON.stringify(timeline));
await context.close();

for (const format of values.format.split(",").filter(Boolean)) {
  const file = join(out, format, `${id}-${lang}`);
  await mkdir(join(out, format), { recursive: true });
  const seconds = await render(browser, timeline, {
    format,
    logo: fileURLToPath(
      new URL("../../public/brand/lockup-dark.svg", import.meta.url),
    ),
    title: scene.title[lang],
    note: words[lang].note,
    end: words[lang].end,
    out: file,
  });
  // prettier-ignore
  await promisify(execFile)("ffmpeg", ["-y", "-loglevel", "error", "-i", `${file}.png`, "-vf", "scale=960:-1", "-quality", "80", `${file}.webp`]);
  const listFile = join(out, "videos.json");
  const list = JSON.parse(await readFile(listFile, "utf8").catch(() => "{}"));
  list[id] = {
    ...list[id],
    [lang]: {
      title: scene.title[lang],
      seconds: Math.round(seconds),
      steps: timeline.captions.map(({ text }) => text),
    },
  };
  await writeFile(listFile, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`${format}/${id}-${lang}.mp4 ${seconds.toFixed(0)} s`);
}
await browser.close();
