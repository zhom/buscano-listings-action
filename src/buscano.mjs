/**
 * @typedef {{ name: string, domain: string, listing: string, status: string, rank: number | null, submit_url: string, page: string }} Directory
 */

const SITE = "https://buscano.com";

/** @param {string} path */
async function get(path) {
  const response = await fetch(`${SITE}${path}`, {
    headers: { "user-agent": "buscano-listings-action", accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  return { status: response.status, body: response.ok ? await response.json() : undefined };
}

/**
 * The product address and the listing pages of a launch.
 * @param {string} slug
 * @returns {Promise<{ url: string, listings: string[] }>}
 */
export async function launch(slug) {
  const { status, body } = await get(`/api/v1/launches/${encodeURIComponent(slug)}`);
  if (status === 404) throw new Error(`Buscano has no launch "${slug}". Use the last part of its address, buscano.com/l/<name>.`);
  if (!body) throw new Error(`Buscano answered ${status} for the launch "${slug}". Run the job again later.`);
  return {
    url: body.url,
    listings: body.listings.map((/** @type {{ listing_url: string }} */ listing) => listing.listing_url),
  };
}

/**
 * The first free directories, by rank, that hold none of the listings.
 * @param {string[]} listings
 * @param {number} count
 * @returns {Promise<Directory[]>}
 */
export async function nextDirectories(listings, count) {
  const { body } = await get("/directories.json");
  if (!body) return [];
  const used = listings.map((url) => URL.parse(url)?.hostname ?? "");
  return body.directories
    .filter((/** @type {Directory} */ row) => row.listing === "free" && ["form_recorded", "unchecked"].includes(row.status))
    .filter((/** @type {Directory} */ row) => !used.some((host) => host === row.domain || host.endsWith(`.${row.domain}`)))
    .sort((/** @type {Directory} */ a, /** @type {Directory} */ b) => (b.rank ?? -1) - (a.rank ?? -1))
    .slice(0, count);
}
