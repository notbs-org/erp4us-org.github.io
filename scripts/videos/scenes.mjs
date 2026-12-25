// The scenes. Each shows one task on the demo data; `prepare` is not recorded.
export const words = {
  de: {
    locale: "de-DE",
    company: "Musterwerk",
    note: "Kurz gezeigt · mit erfundenen Beispieldaten",
    end: {
      title: "Hilf uns, besser zu werden, und gib uns einen Stern auf GitHub",
      url: "★ github.com/notbs-org/core",
      note: "notbs.org · Open Source. Kostenlos, auch für Unternehmen.",
    },
  },
  en: {
    locale: "en-US",
    company: "Example Machine",
    note: "A short walkthrough with made-up sample data",
    end: {
      title: "Help us improve and leave us a star on GitHub",
      url: "★ github.com/notbs-org/core",
      note: "notbs.org · Open source. Free, also for businesses.",
    },
  },
};

/** The part of the window that holds a record or a list, without the sidebar. */
const RECORD = { x: 325, y: 72, width: 1068, height: 600 };

/** The search dialog. */
const SEARCH = { x: 338, y: 40, width: 860, height: 480 };

/** The customer's inquiry that the assistant reads. */
export const inquiry = (lang) =>
  lang === "de"
    ? {
        name: "Anfrage-Zarwenko.pdf",
        mimeType: "application/pdf",
        buffer: pdf([
          "Zarwenko Drucktechnik GmbH & Co KG",
          "Anfrage",
          "Bitte senden Sie uns ein Angebot für folgende Teile:",
          "4 x SPR-2001",
          "2 x SPR-2003",
        ]),
      }
    : {
        name: "Inquiry-Torlith.pdf",
        mimeType: "application/pdf",
        buffer: pdf([
          "Torlith Kunststoffverarbeitung GmbH & Co KG",
          "Inquiry",
          "Please quote the following parts:",
          "4 x SPR-2001",
          "2 x SPR-2003",
        ]),
      };

/** A day as the date field of that language takes it. */
const inDays = (days, lang) => {
  const day = new Date(Date.now() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return lang === "de" ? day.split("-").reverse().join(".") : day;
};

/** A one-page PDF with a readable text layer. */
function pdf(lines) {
  const text = lines
    .map((line) => `(${line.replace(/[\\()]/g, "\\$&")}) Tj T*`)
    .join(" ");
  const stream = `BT /F1 12 Tf 18 TL 56 780 Td ${text} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return String(at).padStart(10, "0");
  });
  const table = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${offsets.map((at) => `${at} 00000 n \n`).join("")}`;
  file += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(file, "latin1");
}

export const scenes = {
  calculation: {
    title: {
      de: "Kalkulieren und Angebot erstellen",
      en: "Calculate a job and quote it",
    },
    async prepare({ page, open, lang }) {
      const de = lang === "de";
      const source = de
        ? "Entladung einer Drehmaschine, erste Schätzung"
        : "Unloading a lathe, first estimate";
      await open("/sales/calculations");
      await page
        .getByRole("button", {
          name: de ? `${source} kopieren` : `Copy ${source}`,
        })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog
        .locator("input")
        .nth(1)
        .fill(
          de
            ? "Entladung einer Drehmaschine, Halle 2"
            : "Unloading a lathe, hall 2",
        );
      await dialog
        .getByRole("button", {
          name: de ? "Angebot anlegen" : "Create quotation",
        })
        .click();
      await page.waitForURL(/calculations\/[0-9a-f-]{36}/);
      await open("/sales/calculations");
    },
    async play(r, { page, name, lang }, caption) {
      caption(
        "Kalkulieren geht, bevor der Kunde feststeht.",
        "You can calculate before the customer is known.",
      );
      r.pause(1500);
      await r.click(
        name(
          "link",
          "Entladung einer Drehmaschine, Halle 2",
          "Unloading a lathe, hall 2",
        ),
      );
      caption(
        "Pakete mit Material und Stunden. Rechts entsteht der Preis.",
        "Packages with material and hours. The price builds up on the right.",
      );
      await r.zoom(RECORD);
      await r.click(
        page.getByRole("button", { name: /Greifer|ripper/ }).first(),
        { after: 1500 },
      );
      const markup = page.locator("#calculation-markup");
      await r.scroll(markup, 560);
      caption(
        "Aufschlag ändern: Preis und Marge rechnen mit.",
        "Change the markup: price and margin follow.",
      );
      const price = page
        .getByRole("heading", { name: /Vom Einkauf|From cost/ })
        .locator("xpath=ancestor::*[.//input][1]");
      await r.zoom(price, 30);
      await r.fill(markup, "20", { delay: 220 });
      await r.click(name("button", "Speichern", "Save"), { after: 600 });
      const margin = page.getByText(/Marge|Margin/).last();
      await r.mark(margin, 1800);
      await r.zoom(RECORD);
      caption("Jetzt den Kunden wählen …", "Now choose the customer …");
      const customer = page.locator("#calculation-customer");
      await r.scroll(customer, 300);
      await r.click(customer, { after: 150 });
      await r.type(lang === "de" ? "Zarw" : "Torl");
      await r.click(page.getByRole("option", { name: /K-10001/ }), {
        after: 700,
      });
      caption("… und das Angebot erzeugen.", "… and create the offer.");
      await r.click(name("button", "Angebot erzeugen", "Write the offer"), {
        after: 900,
      });
      await r.click(
        name("tab", "Angebot für den Kunden", "Offer for the customer"),
      );
      caption(
        "Der Kunde sieht Pakete, Texte und Preise. Die Kalkulation bleibt intern.",
        "The customer sees packages, texts and prices. The calculation stays internal.",
      );
      r.pause(2000);
      await r.click(name("button", "Angebot ausgeben", "Issue quotation"));
      caption(
        "Gültigkeit setzen und ausgeben: Das Angebot bekommt seine Nummer.",
        "Set the validity and issue it: the offer gets its number.",
      );
      await r.fill(page.locator("#quotation-valid-through"), inDays(40, lang), {
        delay: 60,
      });
      await r.press("Tab", 300);
      await r.click(
        page.getByRole("button", {
          name: /Mit dieser Gültigkeit|with this validity/i,
        }),
        {
          after: 1800,
        },
      );
      caption(
        "Der Kunde will etwas anderes? Neue Version, gleiche Nummer.",
        "The customer wants a change? New version, same number.",
      );
      await r.click(
        name("button", "Neue Version beginnen", "Start new version"),
        {
          after: 400,
        },
      );
      caption(
        "Version 1 gilt weiter, bis du Version 2 ausgibst.",
        "Version 1 stays valid until you issue version 2.",
      );
      await r.zoom(
        page
          .locator("main")
          .getByText(/Version 2/)
          .first(),
        240,
      );
      r.pause(2400);
      r.poster = 5000;
    },
  },

  files: {
    title: {
      de: "Auftragsakte und Kundenakte",
      en: "Order file and customer file",
    },
    async play(r, { page, name, lang }, caption) {
      caption(
        "Die Startseite zeigt, welcher Auftrag hängt.",
        "The start page shows which order is stuck.",
      );
      r.pause(1300);
      await r.click(
        page
          .getByRole("link", {
            name: /(Akte öffnen|Open order file).*SO-00000005/,
          })
          .first(),
      );
      caption(
        "In der Auftragsakte steht alles zu diesem Auftrag.",
        "The order file holds everything about this order.",
      );
      await r.zoom(RECORD);
      r.pause(700);
      const next = page
        .getByText(lang === "de" ? "Nächster Schritt" : "Next step", {
          exact: true,
        })
        .locator("xpath=..");
      caption(
        "Warum er hängt und was als Nächstes zu tun ist.",
        "Why it is stuck and what to do next.",
      );
      await r.zoom(next, 130);
      await r.mark(next, 2200, 4);
      await r.zoom(RECORD);
      caption(
        "Die Chronik: wer hat wann was gemacht, mit Belegen.",
        "The timeline: who did what and when, with the documents.",
      );
      await r.move(page.getByRole("button", { name: /SO-00000005.*\.pdf/ }));
      caption(
        "Dasselbe gibt es für jeden Kunden. Such ihn einfach.",
        "The same exists for every customer. Just search.",
      );
      await r.zoom();
      await r.click(
        page
          .getByRole("button", { name: /Strg K|Ctrl K|Suchen|Search/ })
          .first(),
      );
      await r.zoom(SEARCH);
      await r.type(lang === "de" ? "Zarwenko" : "Torlith");
      await r.click(page.getByRole("option", { name: /K-10001/ }).first());
      await r.zoom(RECORD);
      await r.click(name("link", "Akte", "File"));
      caption(
        "Kundenakte: Angebote, Aufträge, Lieferungen, Rechnungen.",
        "Customer file: quotations, orders, deliveries, invoices.",
      );
      r.pause(1200);
      const figures = page.locator("nabs-figure-tiles").first();
      caption(
        "Oben stehen Umsatz und offene Posten.",
        "Revenue and open items are at the top.",
      );
      await r.mark(figures, 2200);
      r.poster = 4500;
    },
  },

  board: {
    title: {
      de: "Auftragsdurchlauf auf dem Board",
      en: "Follow orders on the board",
    },
    async play(r, { page, name }, caption) {
      caption("Wo steht welcher Auftrag?", "Where does each order stand?");
      r.pause(700);
      await r.click(name("link", "Auftragsdurchlauf", "Order flow"));
      caption(
        "Jede Spalte ist eine Phase, jede Karte ein Auftrag.",
        "Each column is a stage, each card an order.",
      );
      r.pause(1200);
      await r.zoom({ x: 270, y: 80, width: 1080, height: 608 });
      r.pause(1200);
      const card = page.getByRole("link", { name: /SO-00000004/ }).first();
      caption(
        "Die Karte nennt Teile, Termin und was klemmt.",
        "The card shows parts, date and what holds it up.",
      );
      await r.zoom(card, 110);
      await r.mark(card, 2200, 4);
      await r.zoom({ x: 270, y: 80, width: 1240, height: 698 });
      caption(
        "Ein Klick zeigt nur die gefährdeten Aufträge.",
        "One click shows only the orders at risk.",
      );
      await r.click(
        page.getByRole("button", { name: /gefährdet|at risk/ }).first(),
        { after: 600 },
      );
      await r.move(card);
      r.pause(1500);
      caption(
        "Als Liste steht der Grund daneben.",
        "The list gives the reason next to each.",
      );
      await r.click(name("button", "Liste", "List"), { after: 600 });
      await r.move(page.getByText(/PO-\d+/).first());
      r.pause(1500);
      caption(
        "Von dort öffnest du die Auftragsakte.",
        "Open the order file from there.",
      );
      await r.click(page.getByRole("link", { name: "SO-00000004" }).first(), {
        after: 600,
      });
      await r.zoom(RECORD);
      caption(
        "Niemand schiebt Karten: Die Phase folgt aus dem, was erledigt ist.",
        "Nobody moves cards: the stage follows from what has been done.",
      );
      r.pause(2600);
      r.poster = 5500;
    },
  },

  assistant: {
    title: {
      de: "Aus einer Anfrage wird ein Angebot",
      en: "From an inquiry to a quotation",
    },
    async play(r, { page, name, lang }, caption) {
      caption(
        "Eine Kundenanfrage ist als PDF gekommen.",
        "A customer sent an inquiry as a PDF.",
      );
      r.pause(900);
      await r.click(name("button", "Assistent fragen", "Ask the assistant"));
      const panel = page.locator(".assistant-sheet");
      caption(
        "Zieh die Datei in den Assistenten und sag, was du brauchst.",
        "Drop the file on the assistant and say what you need.",
      );
      await r.drop(panel, inquiry(lang));
      await r.zoom({ x: 1000, y: 424, width: 536, height: 440 });
      await r.type(
        lang === "de"
          ? "Mach daraus ein Angebot"
          : "Make a quotation from this",
      );
      await r.click(panel.locator("button[type=submit]").last());
      const apply = name("button", "Übernehmen", "Apply");
      await apply.waitFor();
      await r.settle(400);
      caption(
        "Er findet Kunde, Artikel und Mengen und nimmt deine Preise.",
        "It finds customer, articles and quantities and uses your prices.",
      );
      await r.zoom({ x: 1000, y: 60, width: 536, height: 440 });
      r.pause(3200);
      caption(
        "Prüfen. Noch ist kein Angebot angelegt.",
        "Check it. No quotation has been created yet.",
      );
      await r.scroll(apply, 640);
      await r.zoom({ x: 1000, y: 400, width: 536, height: 440 });
      r.pause(1500);
      caption(
        "Erst du übernimmst den Vorschlag.",
        "Only you apply the proposal.",
      );
      await r.click(apply, { after: 1400 });
      await r.click(name("link", "Angebot öffnen", "Open the quotation"));
      await r.zoom(RECORD);
      caption(
        "Der Angebotsentwurf ist fertig zum Weiterbearbeiten.",
        "The draft quotation is ready to work on.",
      );
      await r.move(
        page.getByRole("link", { name: /Zarwenko|Torlith/ }).first(),
      );
      r.pause(1800);
      r.poster = 9000;
    },
  },

  article: {
    title: {
      de: "Artikel anlegen und taggen",
      en: "Create and tag an article",
    },
    async prepare({ open }) {
      await open("/products");
    },
    async play(r, { page, name, lang }, caption) {
      const de = lang === "de";
      caption(
        "Ein neuer Artikel auf einer Seite.",
        "A new article on one page.",
      );
      r.pause(700);
      await r.click(name("link", "Artikel anlegen", "Register article"));
      await r.zoom({ x: 325, y: 72, width: 800, height: 450 });
      caption(
        "Name eintippen, die Artikelnummer wird vorgeschlagen.",
        "Type the name; an article number is suggested.",
      );
      await r.fill(
        page.locator("#name"),
        de ? "Servomotor 48 V, 750 W" : "Servo motor 48 V, 750 W",
      );
      await r.mark(page.locator("#sku"), 1500);
      caption(
        "Die Klasse bringt ihre Merkmale mit.",
        "The class brings its attributes along.",
      );
      const cls = page.locator("#article-new-class");
      await r.scroll(cls, 200);
      await r.choose(cls, de ? "Motoren" : "Motors");
      await r.fill(
        page.getByLabel(/Nennleistung|Rated power/).first(),
        de ? "0,75" : "0.75",
        {
          delay: 120,
        },
      );
      await r.fill(
        page.getByLabel(/Nennspannung|Rated voltage/).first(),
        "48",
        { delay: 120 },
      );
      caption("Verkaufspreis dazu.", "Add the sales price.");
      const price = page.locator("#new-article-sales-price");
      await r.fill(price, de ? "249,00" : "249.00", { delay: 90 });
      caption(
        "Mit einem Tag findest du ihn später schnell wieder.",
        "A tag helps you find it again later.",
      );
      const tag = name("button", "Tag hinzufügen", "Add tag");
      await r.scroll(tag, 300);
      await r.click(tag, { after: 200 });
      await r.type(de ? "Schn" : "Fast");
      await r.click(
        page.getByRole("option", { name: /Schnelldreher|Fast mover/ }),
      );
      await r.click(name("button", "Artikel anlegen", "Create article"), {
        after: 1800,
      });
      caption(
        "Fertig. Über den Tag kommst du später wieder hin.",
        "Done. The tag leads you back to it later.",
      );
      await r.click(
        page.getByRole("button", { name: /Suchen oder Ziel|Search or enter/ }),
      );
      await r.zoom(SEARCH);
      await r.type(de ? "#Schnelldreher" : "#Fast mover");
      r.pause(2800);
      r.poster = 6500;
    },
  },

  search: {
    title: {
      de: "Eine Suche für alles",
      en: "One search for everything",
    },
    async play(r, { page, lang }, caption) {
      const de = lang === "de";
      caption(
        "Ein Feld für Kunden, Aufträge und Artikel.",
        "One field for customers, orders and articles.",
      );
      r.pause(600);
      await r.click(
        page
          .locator("main")
          .getByRole("button", { name: /Suchen oder Ziel|Search or enter/ })
          .first(),
        { after: 500 },
      );
      const clear = async () => {
        await r.press("ControlOrMeta+A", 100);
      };
      await r.zoom(SEARCH);
      caption("Ein Name …", "A name …");
      await r.type(de ? "Zarwenko" : "Torlith");
      r.pause(1500);
      await clear();
      caption("… eine kurze Auftragsnummer …", "… a short order number …");
      await r.type("SO-4", { delay: 130 });
      r.pause(1700);
      await clear();
      caption("… ein Teil des Artikelnamens …", "… part of an article name …");
      await r.type(de ? "Zahnriemen" : "Filter cartridge");
      r.pause(1700);
      await clear();
      caption("… oder ein Tag.", "… or a tag.");
      await r.type(de ? "#Schnelldreher" : "#Fast mover");
      r.pause(1500);
      caption("Enter öffnet den Treffer.", "Enter opens the hit.");
      await r.press("ArrowDown", 900);
      await r.press("Enter", 500);
      await r.zoom(RECORD);
      r.pause(1800);
      r.poster = 5000;
    },
  },

  bom: {
    title: {
      de: "Die Stückliste am Artikel",
      en: "The bill of materials on the article",
    },
    async prepare({ page, open }) {
      await open("/products");
      await page
        .getByRole("button", { name: /suchen|search/i })
        .first()
        .click();
      await page.getByRole("dialog").locator("input").first().fill("MCH-1001");
      await page
        .getByRole("option", { name: /MCH-1001/ })
        .first()
        .waitFor();
      await page.keyboard.press("Enter");
      await page.waitForFunction(
        () => !document.querySelector("[role=dialog]"),
      );
      await page.waitForLoadState("networkidle");
    },
    async play(r, { page, name }, caption) {
      caption(
        "Baugruppen tragen ein Symbol. Es führt zur Stückliste.",
        "Assemblies carry an icon. It leads to the bill of materials.",
      );
      r.pause(900);
      await r.click(
        page
          .getByRole("link", {
            name: /(Stückliste öffnen|Open the bill of materials) · MCH-1001/,
          })
          .first(),
      );
      caption(
        "Alle Ebenen als Baum, mit Menge und Bestand.",
        "Every level as a tree, with quantity and stock.",
      );
      await r.zoom({ x: 325, y: 260, width: 1068, height: 600 });
      r.pause(1200);
      const pieces = page.locator("#article-bom-pieces");
      caption(
        "Drei Stück bauen? Die Mengen rechnen mit.",
        "Building three? The quantities follow.",
      );
      await r.fill(pieces, "3", { delay: 250 });
      await r.click(name("button", "Berechnen", "Calculate"), { after: 1200 });
      const part = page.getByRole("link", { name: /PRT-/ }).nth(1);
      await r.mark(
        part.locator("xpath=ancestor::*[@role='treeitem'][1]"),
        2000,
        2,
      );
      caption(
        "Ein Klick öffnet die Baugruppe darunter …",
        "One click opens the subassembly …",
      );
      await r.click(page.getByRole("link", { name: "BG-4002" }).first(), {
        after: 2400,
      });
      caption("… und wieder zurück nach oben.", "… and back up again.");
      await r.click(page.locator(".ways a").first(), { after: 2200 });
      r.poster = 4500;
    },
  },
};
