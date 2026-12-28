/**
 * Finds credentials that must never be committed or shipped inside an app bundle.
 * Used by `npm run security:scan` (source files and built bundles) and in CI.
 *
 * It reports WHICH rule matched and WHERE, never the secret itself (only a 4-character masked
 * preview), so its output is safe to paste into a ticket or a CI log.
 */

/** A value that is obviously a placeholder in an example file, not a real secret. */
export function isPlaceholder(value) {
  const v = String(value)
    .trim()
    .replace(/^["'`]|["'`,;]$/g, "");
  return (
    v === "" ||
    /^(your|my|change|replace|example|placeholder|todo|xxx|<|\[|\$\{|\.\.\.|%)/i.test(v) ||
    /(placeholder|example|changeme|your[-_]|<[^>]*>|\[[^\]]*\]|xxxx|\*\*\*)/i.test(v) ||
    /^(true|false|null|undefined|process\.env|env\.|z\.)/i.test(v) ||
    // the dummy passwords every tutorial uses
    /^(password|passwd|pass|postgres|secret|admin|test|root|user|dummy)\d{0,4}$/i.test(v)
  );
}

const ASSIGNMENT_NAMES = [
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "IMAGEKIT_PRIVATE_KEY",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "EXPO_ACCESS_TOKEN",
  "SENTRY_AUTH_TOKEN",
  "DATABASE_URL",
  "DB_PASSWORD",
].join("|");

function decodeJwtRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload === "object" && payload ? (payload.role ?? "none") : null;
  } catch {
    return null; // not a real JWT (a minified string that only looks like one)
  }
}

/**
 * @typedef {{ name: string, regex: RegExp, accept?: (match: RegExpExecArray) => boolean }} Rule
 * @type {Rule[]}
 */
export const RULES = [
  {
    name: "JWT (a Supabase service key is a JWT with role service_role)",
    regex: /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/g,
    // the public "anon" key is meant to be in apps; anything else is a credential
    accept: (m) => {
      const role = decodeJwtRole(m[0]);
      return role !== null && role !== "anon";
    },
  },
  {
    name: "Supabase secret key (sb_secret_...)",
    // a key is ONE short random run; a long run of joined words is a bundle's string table
    regex: /sb_secret_[A-Za-z0-9_-]{20,64}(?![A-Za-z0-9_-])/g,
    // real keys are random (digits + mixed case); the same prefix followed by plain words is just
    // supabase-js checking the key format
    accept: (m) =>
      (m[0].match(/\d/g) ?? []).length >= 3 && /[A-Z]/.test(m[0]) && /[a-z]/.test(m[0]),
  },
  { name: "Razorpay key", regex: /rzp_(?:live|test)_[A-Za-z0-9]{8,}/g },
  { name: "ImageKit private key", regex: /\bprivate_[A-Za-z0-9+/=]{20,}/g },
  {
    name: "Database URL with a password",
    regex: /postgres(?:ql)?:\/\/[^:\s/@]+:([^@\s'"]{3,})@/g,
    accept: (m) => !isPlaceholder(decodeURIComponent(m[1])),
  },
  {
    name: "Private key block",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY(?: BLOCK)?-----/g,
  },
  { name: "AWS access key id", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "GitHub token", regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { name: "Slack token", regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { name: "Google API key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    name: "Secret assigned in a file",
    regex: new RegExp(
      `\\b(?:${ASSIGNMENT_NAMES})[ \\t]*[:=][ \\t]*(['"\`]?)([^\\s'"\`#]+)\\1`,
      "g",
    ),
    // a database URL is judged by its own rule (is the password real?), not as a whole
    accept: (m) => !isPlaceholder(m[2]) && !/^postgres(?:ql)?:\/\//i.test(m[2]),
  },
];

/** A line (or the line above it) can say `secret-scan:allow` when a value is a deliberate fake. */
function isAllowed(text, index) {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  const line = text.slice(start, end === -1 ? undefined : end);
  if (line.includes("secret-scan:allow")) return true;
  if (start === 0) return false;
  const prevStart = text.lastIndexOf("\n", start - 2) + 1;
  return text.slice(prevStart, start).includes("secret-scan:allow");
}

const mask = (text) => `${String(text).slice(0, 4)}… (${String(text).length} chars)`;

/**
 * @param {string} text
 * @param {{ extra?: string[] }} [options] extra literal strings that must never appear (for
 *   example a password that was once pasted into a chat)
 * @returns {{ rule: string, line: number, preview: string }[]}
 */
export function scanText(text, { extra = [] } = {}) {
  const findings = [];
  const lineOf = (index) => {
    let line = 1;
    for (let i = text.indexOf("\n"); i !== -1 && i < index; i = text.indexOf("\n", i + 1))
      line += 1;
    return line;
  };

  for (const rule of RULES) {
    rule.regex.lastIndex = 0;
    for (const match of text.matchAll(rule.regex)) {
      if (rule.accept && !rule.accept(match)) continue;
      if (isAllowed(text, match.index)) continue;
      findings.push({ rule: rule.name, line: lineOf(match.index), preview: mask(match[0]) });
    }
  }
  for (const literal of extra.filter((s) => s && s.length >= 6)) {
    for (
      let at = text.indexOf(literal);
      at !== -1;
      at = text.indexOf(literal, at + literal.length)
    ) {
      findings.push({ rule: "A known leaked value", line: lineOf(at), preview: mask(literal) });
    }
  }
  return findings;
}
