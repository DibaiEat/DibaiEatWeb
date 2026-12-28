import { EN_KEYS, EN_STRINGS } from "./en.js";
import { HI_STRINGS } from "./hi.js";

export { EN_KEYS, EN_STRINGS };

/** Languages whose strings ship inside the apps (they work offline). */
export const BUNDLED_TRANSLATIONS = Object.freeze({ hi: HI_STRINGS });

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** @param {string} text @returns {Set<string>} names of the {{placeholders}} in `text` */
export function placeholdersOf(text) {
  return new Set([...String(text).matchAll(PLACEHOLDER)].map((m) => m[1]));
}

/**
 * Fills {{name}} placeholders. Values are inserted as plain text; a missing value becomes empty.
 * @param {string} template
 * @param {Record<string, string | number>} [params]
 */
export function interpolate(template, params = {}) {
  return String(template).replace(PLACEHOLDER, (_m, name) =>
    Object.hasOwn(params, name) ? String(params[name]) : "",
  );
}

/**
 * A translation may only use placeholders that the English text has, so a translator cannot make
 * the app print values it was never given.
 * @param {string} key
 * @param {string} value
 */
export function isValidTranslation(key, value) {
  if (!Object.hasOwn(EN_STRINGS, key)) return false;
  if (typeof value !== "string" || value.length < 1 || value.length > 500) return false;
  const allowed = placeholdersOf(EN_STRINGS[key]);
  return [...placeholdersOf(value)].every((name) => allowed.has(name));
}

/**
 * Builds a translator. Lookup order: the bundles you pass (most specific first), then English.
 * @param {Record<string, string>[]} bundles
 */
export function createTranslator(bundles = []) {
  return function t(key, params) {
    for (const bundle of bundles) {
      if (bundle && Object.hasOwn(bundle, key)) return interpolate(bundle[key], params);
    }
    return Object.hasOwn(EN_STRINGS, key) ? interpolate(EN_STRINGS[key], params) : key;
  };
}
