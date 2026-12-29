/** Money arrives as integer paise. Display only. */
export function money(paise, symbol = "₹") {
  if (!Number.isFinite(paise)) return `${symbol}0`;
  const rupees = paise / 100;
  return `${symbol}${rupees.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2 })}`;
}

/** Compact money for axes/tiles: ₹1.2K, ₹3.4L, ₹1.1Cr. */
export function moneyCompact(paise, symbol = "₹") {
  const r = paise / 100;
  const abs = Math.abs(r);
  const fmt = (n, suffix) => `${symbol}${Number.isInteger(n) ? n : n.toFixed(1)}${suffix}`;
  if (abs >= 1e7) return fmt(r / 1e7, "Cr");
  if (abs >= 1e5) return fmt(r / 1e5, "L");
  if (abs >= 1e3) return fmt(r / 1e3, "K");
  return `${symbol}${Math.round(r)}`;
}

export const number = (n) => Number(n ?? 0).toLocaleString("en-IN");

/** An ISO time as a datetime-local field wants it (in the viewer's own time zone). */
export const toLocalInput = (iso) => {
  const d = new Date(iso ?? NaN);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Is something with a start and an end running now? Returns "active", "off", "scheduled" or "ended". */
export const runState = ({ isActive, startsAt, endsAt }, now = Date.now()) => {
  if (!isActive) return "off";
  if (endsAt && new Date(endsAt).getTime() <= now) return "ended";
  if (startsAt && new Date(startsAt).getTime() > now) return "scheduled";
  return "active";
};

export const dateTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
};

/** "just now", "12 min ago", "3 h ago"; older than a day: the date and time. */
export const ago = (iso, now = Date.now()) => {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  return min < 24 * 60 ? `${Math.floor(min / 60)} h ago` : dateTime(iso);
};

export const STATUS_LABELS = {
  placed: "New",
  accepted: "Accepted",
  rejected: "Rejected",
  preparing: "Preparing",
  ready: "Ready",
  driver_assigned: "Rider coming",
  picked_up: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_LABELS = {
  cod: "Cash on delivery",
  wallet: "Wallet",
  razorpay: "Online",
  pos_cash: "POS cash",
  pos_upi: "POS UPI",
};

/** YYYY-MM-DD, `daysAgo` days before today (local). */
export function isoDay(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return new Intl.DateTimeFormat("en-CA").format(d);
}

/**
 * CSV helpers (no dependency). Parsing follows RFC 4180: quoted fields, escaped quotes, CRLF.
 * Output quotes every field. Formula-looking text is already neutralized by the API on export.
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

export const toCsv = (rows) =>
  rows
    .map((r) => r.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\r\n");

export function downloadText(filename, text, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
