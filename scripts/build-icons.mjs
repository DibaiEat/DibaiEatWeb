// Collects the icon names used in src into one small file: public/icons.svg. Run: npm run icons
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const svgDir = path.join(root, "node_modules/ionicons/dist/svg");
const names = new Set();

(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["server", "shared", "fonts"].includes(entry.name)) walk(file);
    } else if (/\.jsx?$/.test(entry.name)) {
      for (const [, name] of readFileSync(file, "utf8").matchAll(/["'`]([a-z][a-z0-9-]+)["'`]/g)) {
        if (existsSync(path.join(svgDir, `${name}.svg`))) names.add(name);
      }
    }
  }
})(path.join(root, "src"));

// Tabs ask for `${name}-outline`.
for (const name of ["home", "search", "receipt", "person", "restaurant", "cash", "time", "cart"])
  for (const n of [name, `${name}-outline`]) names.add(n);

const symbols = [...names].sort().map((name) => {
  const svg = readFileSync(path.join(svgDir, `${name}.svg`), "utf8");
  const [, box, body] = svg.match(/viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
  const inner = body
    .replace(/<title>.*?<\/title>/g, "")
    .replace(/class="([^"]*)"/g, (_m, c) =>
      [
        c.includes("ionicon-fill-none") ? 'fill="none"' : "",
        c.includes("ionicon-stroke-width") ? 'stroke-width="32"' : "",
      ].join(" "),
    );
  return `<symbol id="${name}" viewBox="${box}" fill="currentColor">${inner}</symbol>`;
});
writeFileSync(
  path.join(root, "public/icons.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join("")}</svg>\n`,
);
console.log(`${names.size} icons`);
