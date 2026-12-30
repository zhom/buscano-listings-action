/** @import { Result, State } from "./listing.mjs" */
/** @import { Directory } from "./buscano.mjs" */

/** Finds the issue of this action again. */
export const MARKER = "<!-- buscano-listings-action -->";

/** @type {Record<State, string>} */
const LABELS = {
  live: "Live",
  named: "Named, no plain link",
  "no-link": "**No link**",
  gone: "**Gone**",
  blocked: "Not checked",
};

/** @type {Record<State, number>} */
const ORDER = { gone: 0, "no-link": 1, named: 2, blocked: 3, live: 4 };

/** @param {Result} result */
export const isLost = (result) => result.state === "gone" || result.state === "no-link";

/** @param {string} text */
const cell = (text) => text.replace(/[|\r\n]/g, " ");

/** @param {string} url */
const host = (url) => URL.parse(url)?.hostname.replace(/^www\./, "") ?? url;

/** @param {Result[]} results */
export function table(results) {
  const rows = results
    .toSorted((a, b) => ORDER[a.state] - ORDER[b.state])
    .map(({ url, state, rel, detail }) => `| [${cell(host(url))}](<${url}>) | ${LABELS[state]} | ${cell(rel || detail)} |`);
  return ["| Directory | Listing | Link |", "| --- | --- | --- |", ...rows].join("\n");
}

/** @param {Result[]} results @param {string} domain */
export function title(results, domain) {
  const lost = results.filter(isLost).length;
  return lost === 1 ? `1 directory no longer links to ${domain}` : `${lost} directories no longer link to ${domain}`;
}

/** @param {Result[]} results */
export const issueBody = (results) =>
  `${MARKER}
${table(results.filter(isLost))}

**Gone** is a page that answers 404 or 410. **No link** is a page that opens without your domain. Submit the product again, or remove the address from the list. The next run updates this issue, and closes it when each listing is live.`;

/** @param {Directory[]} directories */
export function suggestions(directories) {
  if (directories.length === 0) return "";
  const rows = directories.map(({ name, submit_url, page }) => `- [${cell(name)}](<${submit_url}>) ([details](<${page}>))`);
  return `### Free directories that are not in your list\n\n${rows.join("\n")}\n\n[All directories](https://buscano.com/directories)`;
}
