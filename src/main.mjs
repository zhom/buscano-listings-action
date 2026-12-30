import { appendFileSync } from "node:fs";
import { launch, nextDirectories } from "./buscano.mjs";
import { checkAll, domainOf } from "./listing.mjs";
import { MARKER, isLost, issueBody, suggestions, table, title } from "./report.mjs";

const SUGGESTED = 5;

/** @param {string} name */
const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim();

/** @param {string} name */
function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run this in GitHub Actions.`);
  return value;
}

/** @param {string} name @param {string | number} value */
const output = (name, value) => appendFileSync(required("GITHUB_OUTPUT"), `${name}=${value}\n`);

/**
 * @param {string} path
 * @param {string} [method]
 * @param {object} [body]
 */
async function github(path, method = "GET", body) {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}${path}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${input("token")}`,
      "user-agent": "buscano-listings-action",
      "x-github-api-version": "2022-11-28",
    },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json().catch(() => ({}));
  if (response.ok) return answer;
  const hint = [403, 404, 410].includes(response.status) ? " Give the job `issues: write` and turn on Issues in the repository settings." : "";
  throw new Error(`GitHub refused ${method} ${path}: ${response.status} ${answer.message ?? ""}.${hint}`);
}

/**
 * Keeps one open issue while a listing is gone.
 * @param {import("./listing.mjs").Result[]} results
 * @param {string} domain
 */
async function keepIssue(results, domain) {
  const issues = `/repos/${required("GITHUB_REPOSITORY")}/issues`;
  const open = await github(`${issues}?state=open&per_page=100`);
  const mine = open.find((/** @type {{ body: string | null }} */ issue) => issue.body?.startsWith(MARKER));
  if (results.some(isLost)) {
    const text = { title: title(results, domain), body: issueBody(results) };
    const issue = await github(mine ? `${issues}/${mine.number}` : issues, mine ? "PATCH" : "POST", text);
    console.log(`Issue: ${issue.html_url}`);
  } else if (mine) {
    await github(`${issues}/${mine.number}/comments`, "POST", { body: "Each listing links to the product again." });
    await github(`${issues}/${mine.number}`, "PATCH", { state: "closed" });
  }
}

async function main() {
  const mode = input("mode") || "issue";
  if (mode !== "issue" && mode !== "check") throw new Error(`mode is "${mode}". Use "issue" or "check".`);
  const slug = input("launch");
  const from = slug ? await launch(slug) : undefined;
  const name = input("domain") || from?.url;
  if (!name) throw new Error("Set `launch`, or set `domain` and `listings`.");
  const domain = domainOf(name);
  const urls = [...new Set([...(from?.listings ?? []), ...input("listings").split(/\s+/).filter(Boolean)])];
  const wrong = urls.find((url) => !/^https?:$/.test(URL.parse(url)?.protocol ?? ""));
  if (wrong) throw new Error(`"${wrong}" in \`listings\` is not an address. Write the full address, one on each line.`);
  if (urls.length === 0) {
    throw new Error("There are no listings to check. Add them to the proof wall of your launch, or to `listings`.");
  }

  const results = await checkAll(urls, domain);
  const lost = results.filter(isLost).length;
  const next = suggestions(await nextDirectories(urls, SUGGESTED).catch(() => []));
  appendFileSync(required("GITHUB_STEP_SUMMARY"), `## Directory listings of ${domain}\n\n${table(results)}\n\n${next}\n`);
  for (const { url, state, rel, detail } of results) console.log([state.padEnd(8), url, rel || detail].join("  "));
  output("live", results.filter((result) => result.state === "live").length);
  output("lost", lost);
  output("results", JSON.stringify(results.map(({ url, state, rel }) => ({ url, state, rel }))));

  if (mode === "issue") await keepIssue(results, domain);
  else if (lost > 0) throw new Error(`${title(results, domain)}. The job summary has the list.`);
}

await main().catch((error) => {
  console.log(`::error::${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
