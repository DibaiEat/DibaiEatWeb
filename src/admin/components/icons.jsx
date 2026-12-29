/** Small outline icons (24px grid, drawn in the current text colour). No icon library needed. */
const PATHS = {
  home: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V11z",
  orders: "M6 2h12v20l-3-2-3 2-3-2-3 2V2z M9 7h6 M9 11h6 M9 15h4",
  pos: "M4 3h16v18H4z M8 7h8 M8 12h2 M14 12h2 M8 16h2 M14 16h2",
  menu: "M5 3v8a3 3 0 0 0 3 3v7 M8 3v6 M11 3v8a3 3 0 0 1-3 3 M17 3c-2 2-3 5-3 8h3v10",
  store: "M3 9l2-5h14l2 5 M3 9v11h18V9 M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0 M9 20v-6h6v6",
  layers: "M12 2l10 6-10 6L2 8l10-6z M2 14l10 6 10-6",
  truck:
    "M2 6h12v10H2z M14 9h4l3 3v4h-7z M5 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M15 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  ticket: "M3 8a2 2 0 0 1 0 8v3h18v-3a2 2 0 0 1 0-8V5H3v3z M10 5v14",
  chat: "M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-5.5A8 8 0 1 1 21 12z",
  star: "M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8l-6.3 3.7 1.6-7.2L2 9.6 9 9z",
  globe:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z",
  megaphone: "M3 11v2a1 1 0 0 0 1 1h3l8 5V5L7 10H4a1 1 0 0 0-1 1z M19 8a5 5 0 0 1 0 8",
  settings: "M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M14 4v4 M10 10v4 M16 16v4",
  trend: "M3 17l6-6 4 4 8-8 M15 7h6v6",
  bag: "M6 7h12l1 14H5L6 7z M9 7a3 3 0 0 1 6 0",
  wallet: "M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z M3 7l12-4v4 M16 14h2",
  percent:
    "M19 5L5 19 M6 6.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0 M15 17.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0",
  check: "M5 12l5 5 9-10",
  plus: "M12 5v14 M5 12h14",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  logout: "M9 21H5V3h4 M16 17l5-5-5-5 M21 12H9",
  alert: "M12 3l10 18H2L12 3z M12 10v5 M12 18h.01",
  chart: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  x: "M6 6l12 12 M18 6L6 18",
  search: "M4 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0 M21 21l-4.3-4.3",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4",
  rocket: "M12 2c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10z M9 15l-3 4 4-1 M15 15l3 4-4-1 M12 8h.01",
  up: "M12 19V5 M5 12l7-7 7 7",
  down: "M12 5v14 M5 12l7 7 7-7",
  chevronDown: "M6 9l6 6 6-6",
  chevronUp: "M6 15l6-6 6 6",
  mail: "M3 5h18v14H3z M3 7l9 6 9-6",
  users:
    "M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1 M9 3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M17 4a3 3 0 0 1 0 6 M21 20v-1a4 4 0 0 0-3-3.9",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2 7.5 2 7.5H4S6 15 6 9z M10 20a2 2 0 0 0 4 0",
  scooter:
    "M4 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M16 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M8 17h8 M18 17l-2.5-8H13 M15.5 9H18 M3 14h8.5l1.5-5H6",
  box: "M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10",
  pizza:
    "M12 2C7 2 3.5 3.5 2 5l10 17L22 5c-1.5-1.5-5-3-10-3z M3.5 7.5C6 6.5 9 6 12 6s6 .5 8.5 1.5 M9 10h.01 M14 12h.01 M11 15h.01",
  burger:
    "M4 10a8 6 0 0 1 16 0z M3 13h18 M4 16h16 M5 16v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2 M9 7h.01 M12 6h.01 M15 7h.01",
  phone:
    "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z",
  pin: "M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12z M9.5 9a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2",
  list: "M4 7h16 M4 12h16 M4 17h16",
  edit: "M4 20h4L19 9l-4-4L4 16v4z M13 7l4 4",
  back: "M15 5l-7 7 7 7",
  send: "M21 3L10 14 M21 3l-7 18-4-7-7-4 18-7z",
  image: "M4 5h16v14H4z M4 16l5-5 4 4 2-2 5 4 M15 9h.01",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  eyeOff:
    "M3 3l18 18 M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1 M6.3 6.4C3.5 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.4 M9.9 9.9a3 3 0 0 0 4.2 4.2",
};

export function Icon({ name, className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[name] ?? PATHS.home} />
    </svg>
  );
}
