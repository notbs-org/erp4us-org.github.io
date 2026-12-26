// Refreshes the release notes shown on the news page, at build time only.
// When GitHub does not answer, the committed notes stay as they are.
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const url =
  "https://api.github.com/repos/notbs-org/platform/releases?per_page=30";
const file = new URL("../src/releases.json", import.meta.url);

/** One entry per version, newest first, with each note once. Older notes name the
 * service before the sentence; that says nothing to a reader. */
export const read = (releases) =>
  releases
    .filter(
      ({ tag_name, draft }) => !draft && /^\d{4}(\.\d+){3}$/.test(tag_name),
    )
    .map(({ tag_name, published_at, html_url, body }) => ({
      version: tag_name,
      date: published_at.slice(0, 10),
      url: html_url,
      notes: [
        ...new Set(
          (body ?? "")
            .split("\n")
            .filter((line) => line.startsWith("- "))
            .map((line) =>
              line
                .slice(2)
                .replace(/^[a-z-]+: /, "")
                .trim(),
            ),
        ),
      ],
    }))
    .filter(({ notes }) => notes.length);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const token = process.env.GITHUB_TOKEN;
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const releases = read(await response.json());
    if (!releases.length) throw new Error("no releases");
    await writeFile(file, `${JSON.stringify(releases, null, 2)}\n`);
    console.log(`Release notes: ${releases.length} versions`);
  } catch (error) {
    console.warn(`Release notes not refreshed: ${error.message}`);
  }
}
