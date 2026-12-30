import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { check, domainOf, read } from "../src/listing.mjs";
import { issueBody, table, title } from "../src/report.mjs";

const PAGE = "https://directory.test/acme";
const filler = `<p>${"Tools for people who launch. ".repeat(12)}</p>`;

test("a link to the domain or a subdomain is live", () => {
  assert.deepEqual(read(`<a class="x" href="https://acme.com/?ref=dir&amp;x=1">Acme</a>`, PAGE, "acme.com"), {
    state: "live",
    rel: "followed",
  });
  assert.equal(read(`<A HREF='https://app.acme.com'>Acme</A>`, PAGE, "acme.com").state, "live");
});

test("a followed link wins over a limited one", () => {
  const limited = `<a rel="noopener ugc nofollow" href=https://acme.com>Acme</a>`;
  assert.equal(read(limited, PAGE, "acme.com").rel, "nofollow ugc");
  assert.equal(read(`${limited}<a href="//www.acme.com">Visit</a>`, PAGE, "acme.com").rel, "followed");
});

test("another domain, a comment and a relative link are not the product", () => {
  const html = `${filler}<a href="https://notacme.com">x</a><a href="/acme">y</a><!-- <a href="https://acme.com">z</a> -->`;
  assert.equal(read(html, PAGE, "acme.com").state, "no-link");
});

test("a domain in script data or a redirect is named, not lost", () => {
  assert.equal(read(`${filler}<a href="/go?u=https%3A%2F%2Facme.com">Visit</a>`, PAGE, "acme.com").state, "named");
  assert.equal(read(`<div id="app"></div><script>{"url":"https://acme.com"}</script>`, PAGE, "acme.com").state, "named");
});

test("an empty shell is not called lost", () => {
  assert.equal(read(`<div id="root"></div><script src="/app.js"></script>`, PAGE, "acme.com").state, "blocked");
});

test("a domain comes from an address or a name", () => {
  assert.equal(domainOf("https://www.acme.com/pricing"), "acme.com");
  assert.equal(domainOf("acme.com"), "acme.com");
  assert.throws(() => domainOf("acme"), /Write it as acme.com/);
});

test("the report puts lost listings first and escapes the table", () => {
  const results = [
    { url: "https://a.test/1", state: /** @type {const} */ ("live"), rel: "followed", detail: "" },
    { url: "https://b.test/2", state: /** @type {const} */ ("gone"), rel: "", detail: "HTTP 404 | x" },
  ];
  assert.match(table(results).split("\n")[2] ?? "", /b\.test.*\*\*Gone\*\*.*HTTP 404 {3}x/);
  assert.equal(title(results, "acme.com"), "1 directory no longer links to acme.com");
  assert.doesNotMatch(issueBody(results), /a\.test/);
});

/** @type {import("node:http").Server} */
let server;
let base = "";
let failures = 0;

before(async () => {
  server = createServer((request, response) => {
    if (request.url === "/flaky" && failures++ === 0) response.writeHead(503).end();
    else if (request.url === "/walled") response.writeHead(403).end("no");
    else if (request.url === "/gone") response.writeHead(404).end();
    else response.end(`<a href="https://acme.com">Acme</a>`);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", () => done(undefined)));
  const address = server.address();
  if (address && typeof address === "object") base = `http://127.0.0.1:${address.port}`;
});
after(() => server.close());

test("the answer of the site sets the state", async () => {
  assert.equal((await check(`${base}/ok`, "acme.com")).state, "live");
  assert.equal((await check(`${base}/gone`, "acme.com")).state, "gone");
  assert.deepEqual(await check(`${base}/walled`, "acme.com"), {
    url: `${base}/walled`,
    state: "blocked",
    rel: "",
    detail: "HTTP 403",
  });
});

test("a server error gets a second try", async () => {
  assert.equal((await check(`${base}/flaky`, "acme.com")).state, "live");
});
