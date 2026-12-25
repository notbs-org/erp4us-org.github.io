// Takes the screenshots of the website from the same installation as the videos.
//   node scripts/videos/shots.mjs [--lang de,en] [--only name,name]
// Writes src/assets/screens/[de/]NAME.webp and NAME-dark.webp for themed ones.
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { inquiry } from "./scenes.mjs";
import { launch, signIn } from "./session.mjs";

const run = promisify(execFile);
const { values } = parseArgs({
  options: {
    lang: { type: "string", default: "de,en" },
    only: { type: "string" },
  },
});
const screens = fileURLToPath(
  new URL("../../src/assets/screens/", import.meta.url),
);

/** Opens a record by its number through the central search. */
async function find({ page, open }, text, option = text) {
  await open("/");
  await page
    .getByRole("button", { name: /suchen|search/i })
    .first()
    .click();
  const input = page.getByRole("dialog").locator("input").first();
  await input.pressSequentially(text);
  await page
    .getByRole("option", { name: option })
    .filter({ hasNotText: /Assistent|assistant/ })
    .first()
    .click();
  await page.waitForURL((url) => url.pathname !== "/");
  await page.waitForTimeout(1500);
}
/** The article list, filtered through its own search. */
async function articles({ page, open }, text) {
  await open("/products");
  await page
    .getByRole("button", { name: /suchen|search/i })
    .first()
    .click();
  const input = page.getByRole("dialog").locator("input").first();
  await input.pressSequentially(text);
  await page.getByRole("option").filter({ visible: true }).first().waitFor();
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
}
const link = (page, name) =>
  page.getByRole("link", { name }).filter({ visible: true }).first();
const button = (page, name) =>
  page.getByRole("button", { name }).filter({ visible: true }).first();

// name → how to get there; `dark` adds the dark version, `phone` a narrow screen.
const shots = {
  today: { dark: true, go: ({ open }) => open("/") },
  search: {
    dark: true,
    async go({ page, open }) {
      await open("/");
      await page
        .getByRole("button", { name: /suchen|search/i })
        .first()
        .click();
      await page
        .getByRole("dialog")
        .locator("input")
        .first()
        .pressSequentially("motor");
      await page.getByRole("option").nth(3).waitFor();
    },
  },
  "order-flow": { dark: true, go: ({ open }) => open("/order-flow") },
  "order-file": {
    dark: true,
    async go({ page, open }) {
      await open("/order-flow");
      await link(page, /SO-00000004/).click();
    },
  },
  "order-file-hero": {
    clip: { x: 262, y: 70, width: 1092, height: 674 },
    go: (stage) => shots["order-file"].go(stage),
  },
  "partner-file": {
    dark: true,
    async go(stage) {
      await find(stage, "K-10001", /K-10001/);
      await link(stage.page, /^(Akte|File)$/).click();
    },
  },
  calculation: {
    dark: true,
    async go({ page, open }) {
      await open("/sales/calculations");
      await link(page, /erste Schätzung|first estimate/).click();
    },
  },
  quotation: {
    dark: true,
    go: (stage) => find(stage, "SQ-24", /SQ-00000024/),
  },
  article: {
    dark: true,
    async go({ page, open, lang }) {
      const de = lang === "de";
      await open("/products/new");
      await page
        .locator("#name")
        .fill(de ? "Servomotor 48 V, 750 W" : "Servo motor 48 V, 750 W");
      await page
        .locator("#article-new-class")
        .selectOption({ label: de ? "Motoren" : "Motors" });
      await button(page, /^(Tag hinzufügen|Add tag)$/).click();
      await page.keyboard.type(de ? "Schn" : "Fast");
      await page
        .getByRole("option", { name: /Schnelldreher|Fast mover/ })
        .click();
    },
  },
  "walk-articles": {
    async go(stage) {
      await articles(stage, "motor");
    },
  },
  "walk-motor": {
    go: (stage) =>
      find(
        stage,
        stage.lang === "de" ? "PRT-3016" : "PRT-3032",
        /PRT-30(16|32)/,
      ),
  },
  "bom-structure": {
    dark: true,
    async go(stage) {
      await articles(stage, "MCH-1001");
      await link(
        stage.page,
        /(Stückliste öffnen|bill of materials) · MCH-1001/,
      ).click();
    },
  },
  "bom-analysis": {
    dark: true,
    async go({ page, open }) {
      await open("/manufacturing/boms/MCH-1001/C");
      await page.getByRole("tab", { name: /Analyse|Analysis/ }).click();
    },
  },
  "purchase-order": {
    async go({ page, open }) {
      await open("/purchase-orders");
      await link(page, /^PO-000000/).click();
    },
  },
  reorder: { go: ({ open }) => open("/purchasing/reorder") },
  roles: { go: ({ open }) => open("/administration/roles") },
  users: { go: ({ open }) => open("/administration/users") },
  "api-access": {
    async go({ page, open }) {
      const name = "CAD-Import";
      await open("/administration/api-access");
      if (await page.getByText(name).count()) return;
      await open("/administration/api-access/new");
      await page.locator("#api-access-name").fill(name);
      await page.getByRole("checkbox").nth(3).click();
      await button(page, /^(API-Zugang anlegen|Create API access)$/).click();
      await page.waitForTimeout(1500);
      await open("/administration/api-access"); // never show the secret
    },
  },
  phone: {
    phone: true,
    async go({ page, open }) {
      await open("/sales/quotations");
      await link(page, /SQ-00000024/).click();
    },
  },
  "ai-programs": {
    async go({ page, open }) {
      await open("/administration/companies");
      const allow = page.getByRole("checkbox", {
        name: /KI-Programm|AI program/,
      });
      if (!(await allow.isChecked())) await allow.click();
      await page.waitForTimeout(1500);
      await open("/");
      await button(page, /Persönliche Einstellungen|Personal settings/).click();
      await page
        .getByRole("menuitem", { name: /KI-Programme|AI programs/ })
        .click();
    },
  },
  assistant: {
    dark: true,
    async go({ page, open, lang }) {
      await open("/");
      await button(page, /Assistent fragen|Ask the assistant/).click();
      const panel = page.locator(".assistant-sheet");
      await panel.locator("input[type=file]").setInputFiles(inquiry(lang));
      await page.keyboard.type(
        lang === "de"
          ? "Mach daraus ein Angebot"
          : "Make a quotation from this",
      );
      await page.keyboard.press("Enter");
      const apply = button(page, /^(Übernehmen|Apply)$/);
      await apply.waitFor();
      await apply.scrollIntoViewIfNeeded();
    },
  },
};

const browser = await launch();
const temp = await mkdtemp(join(tmpdir(), "nabs-shots-"));
for (const lang of values.lang.split(",")) {
  for (const phone of [false, true]) {
    const names = Object.keys(shots).filter(
      (name) =>
        !!shots[name].phone === phone &&
        (!values.only || values.only.split(",").includes(name)),
    );
    if (!names.length) continue;
    const stage = await signIn(browser, lang, {
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: phone ? 2 : 1.5,
    });
    if (phone) await stage.page.setViewportSize({ width: 390, height: 844 });
    for (const name of names) {
      try {
        await shots[name].go({ ...stage, lang });
      } catch (error) {
        console.error(`${lang}/${name}: ${error.message.split("\n")[0]}`);
        continue;
      }
      for (const theme of shots[name].dark ? ["light", "dark"] : ["light"]) {
        await stage.page.emulateMedia({ colorScheme: theme });
        await stage.page.waitForLoadState("networkidle");

        await stage.page.waitForTimeout(900);
        const file = `${name}${theme === "dark" ? "-dark" : ""}`;
        const png = join(temp, `${file}.png`);
        await stage.page.screenshot({ path: png, clip: shots[name].clip });
        const target = join(screens, lang === "de" ? "de" : "", `${file}.webp`);
        // prettier-ignore
        await run("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-quality", "82", target]);
        console.log(`${lang}/${file}`);
      }
      await stage.page.emulateMedia({ colorScheme: "light" });
    }
    await stage.context.close();
  }
}
await rm(temp, { recursive: true });
await browser.close();
