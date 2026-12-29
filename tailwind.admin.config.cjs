/** The admin panel (src/admin/admin.css). The other parts have tailwind.config.cjs. */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/admin/**/*.{js,jsx}", "./src/app/admin/**/*.{js,jsx}", "./src/core/stand.jsx"],
  // `dark:` follows the same rule as the colour tokens in src/admin/admin.css: the OS preference, unless
  // the page forces a theme with <html data-theme="light|dark">.
  darkMode: [
    "variant",
    [
      '@media (prefers-color-scheme: dark) { &:where(:root:not([data-theme="light"]), :root:not([data-theme="light"]) *) }',
      '&:where([data-theme="dark"], [data-theme="dark"] *)',
    ],
  ],
  theme: {
    extend: {
      // a tablet gets the layout of a phone: beside the menu there is no room for the tables
      screens: { md: "1024px" },
      fontFamily: { sans: ["var(--font-jakarta)", "system-ui", "Segoe UI", "sans-serif"] },
      colors: {
        bg: "var(--bg)",
        card: "var(--card)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        faint: "var(--faint)",
        line: "var(--line)",
        title: "var(--title)",
        brand: { 50: "#FFF3EE", 100: "#FFE1D4", 500: "#F2511E", 600: "#D8201C", 700: "#A91217" },
      },
      // red words: a lighter red on the dark theme, where the button red is too dim to read
      textColor: { brand: { 600: "var(--accent)" } },
      boxShadow: { soft: "0 8px 26px rgba(120, 40, 10, 0.08)" },
    },
  },
  plugins: [],
};
