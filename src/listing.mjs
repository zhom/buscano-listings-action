/**
 * @typedef {"live" | "named" | "no-link" | "gone" | "blocked"} State
 * live: a link to the domain. named: the page has the domain, but in no plain link. no-link: the page
 * opens without the domain. gone: 404 or 410. blocked: the site gave this check no readable page.
 *
 * @typedef {{ url: string, state: State, rel: string, detail: string }} Result
 */

const USER_AGENT = "buscano-listings-action (+https://github.com/zhom/buscano-listings-action)";
const TIMEOUT_MS = 20_000;
const AT_ONCE = 5;
/** Less text than this is the shell of a page that a script draws. */
const SHELL_TEXT = 200;

/** @type {Record<string, string>} */
const ENTITIES = { amp: "&", quot: '"', apos: "'", "#38": "&", "#39": "'", "#x26": "&", "#x2f": "/", "#47": "/" };

/** @param {string} value */
const decode = (value) => value.replace(/&(#?\w+);/g, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole);

/**
 * The domain without a protocol, a path or `www.`.
 * @param {string} value
 */
export function domainOf(value) {
  const text = value.trim();
  const url = URL.parse(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  if (!url || !url.hostname.includes(".")) throw new Error(`"${value}" is not a domain. Write it as acme.com.`);
  return url.hostname.replace(/^www\./, "");
}

/** @param {string} html @param {string} name */
function attribute(html, name) {
  const match = html.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? decode(match[1] ?? match[2] ?? match[3] ?? "") : undefined;
}

/**
 * Reads what a listing page says about a domain.
 * @param {string} html
 * @param {string} page the address of the page
 * @param {string} domain
 * @returns {{ state: "live" | "named" | "no-link" | "blocked", rel: string }}
 */
export function read(html, page, domain) {
  const shown = html.replace(/<!--[\s\S]*?-->/g, "");
  const plain = shown.replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, "");
  let best;
  for (const [tag] of plain.matchAll(/<a\s[^>]*>/gi)) {
    const host = URL.parse(attribute(tag, "href") ?? "", page)?.hostname;
    if (host !== domain && !host?.endsWith(`.${domain}`)) continue;
    const rel = (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/);
    const limits = ["nofollow", "ugc", "sponsored"].filter((value) => rel.includes(value));
    if (limits.length === 0) return { state: "live", rel: "followed" };
    best ??= limits.join(" ");
  }
  if (best) return { state: "live", rel: best };
  const name = new RegExp(`(?<![a-z0-9-])${domain.replaceAll(".", "\\.")}(?![a-z0-9-])`, "i");
  if (name.test(shown.replace(/%2f/gi, "/"))) return { state: "named", rel: "" };
  const text = plain.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return { state: text.length < SHELL_TEXT ? "blocked" : "no-link", rel: "" };
}

/**
 * @param {string} url
 * @param {string} domain
 * @returns {Promise<Result>}
 */
export async function check(url, domain) {
  let detail = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: "text/html" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404 || response.status === 410) {
        return { url, state: "gone", rel: "", detail: `HTTP ${response.status}` };
      }
      if (response.ok) {
        const { state, rel } = read(await response.text(), response.url, domain);
        return { url, state, rel, detail: state === "blocked" ? "the page needs a browser" : "" };
      }
      detail = `HTTP ${response.status}`;
      if (response.status < 500) break;
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      detail = cause instanceof Error ? cause.message || cause.name : String(cause);
    }
  }
  return { url, state: "blocked", rel: "", detail };
}

/**
 * @param {string[]} urls
 * @param {string} domain
 */
export async function checkAll(urls, domain) {
  /** @type {Result[]} */
  const results = [];
  for (let start = 0; start < urls.length; start += AT_ONCE) {
    results.push(...(await Promise.all(urls.slice(start, start + AT_ONCE).map((url) => check(url, domain)))));
  }
  return results;
}
