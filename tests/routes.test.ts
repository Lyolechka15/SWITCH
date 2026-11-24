import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";

import { siteHref, siteRoute } from "../components/siteRoutes";

const routes = [
  "/", "/account", "/achievements", "/calendar", "/catalog", "/messages",
  "/profile", "/ratings", "/settings", "/teachers", "/wallet",
];

test("covers every implemented page route", () => {
  const app = new URL("../app/", import.meta.url);
  assert.ok(existsSync(new URL("page.tsx", app)));
  const pageRoutes = readdirSync(app, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(new URL(`${entry.name}/page.tsx`, app)))
    .map(entry => `/${entry.name}`);

  assert.deepEqual(["/", ...pageRoutes].sort(), [...routes].sort());
});

for (const [base, prefix] of [["/", ""], ["/SWITCH/", "/SWITCH"]]) {
  test(`generates and recognizes all application routes for ${base}`, () => {
    for (const route of routes) {
      const href = siteHref(route, base);
      assert.equal(href, `${prefix}${route}`);
      assert.equal(siteRoute(href, base), route);
    }
  });
}

test("keeps external URLs and links relative to the current page", () => {
  for (const href of ["https://example.com/", "//example.com/", "mailto:a@example.com", "#top", "?page=2"]) {
    assert.equal(siteHref(href, "/SWITCH/"), href);
  }
  assert.equal(siteHref("catalog?q=python#results", "/SWITCH/"), "/SWITCH/catalog?q=python#results");
});

test("normalizes trailing slashes and removes the base only at a path boundary", () => {
  assert.equal(siteRoute("/SWITCH", "/SWITCH/"), "/");
  assert.equal(siteRoute("/SWITCH/catalog/", "/SWITCH/"), "/catalog");
  assert.equal(siteRoute("/catalog", "/SWITCH/"), "/catalog");
  assert.equal(siteRoute("/SWITCH-other/catalog", "/SWITCH/"), "/SWITCH-other/catalog");
});
