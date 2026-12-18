// Writes dist/client/sitemap.xml from the pre-built public pages, so Google
// finds every page at its final address (with the trailing slash GitHub Pages
// redirects to). Private pages (dashboard, player app, sign-in) are left out.
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SITE = "https://nordiccapitals.fi";
const root = "dist/client";
const skip = /^\/(admin|app|portal|signin|reset-password)(\/|$)/;

const pages = [];
(function walk(dir, path) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, `${path}${name}/`);
    else if (name === "index.html" && !skip.test(path)) pages.push(path);
  }
})(root, "/");

pages.sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join("\n")}
</urlset>
`;
writeFileSync(join(root, "sitemap.xml"), xml);
console.log(`sitemap.xml: ${pages.length} pages`);
