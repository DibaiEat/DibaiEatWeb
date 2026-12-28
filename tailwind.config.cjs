/** The shop, the restaurant panel and the rider panel. The admin panel has tailwind.admin.config.cjs. */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{js,jsx}",
    "!./src/app/admin/**",
    "./src/{native,core,customer,vendor,driver}/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "Noto Sans Devanagari", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#FFF3EE",
          100: "#FFE1D4",
          200: "#FFC9BE",
          300: "#FFA597",
          500: "#F2511E",
          600: "#D8201C",
          700: "#A91217",
        },
        cta: "#D8201C", // the main button of a screen
        ink: { 900: "#1B1B1F", 700: "#3B3B42", 500: "#6B6B76", 300: "#B8B8C0", 100: "#EDEDF0" },
        surface: "#FFF8EE",
      },
      padding: { safe: "max(1rem, env(safe-area-inset-bottom))" },
      keyframes: {
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        "slide-up": {
          from: { transform: "translateY(40%)", opacity: 0 },
          to: { transform: "none", opacity: 1 },
        },
        pop: {
          from: { transform: "scale(.94)", opacity: 0 },
          to: { transform: "none", opacity: 1 },
        },
        // ---- the landing page ----
        land: {
          "0%": { transform: "translateY(-90%) rotate(-16deg) scaleY(1.35)", opacity: 0 },
          "55%": { transform: "translateY(7%) rotate(3deg) scaleY(.82)", opacity: 1 },
          "78%": { transform: "translateY(-4%) scaleY(1.06)" },
          "100%": { transform: "none" },
        },
        flood: {
          from: { clipPath: "circle(0% at 70% 55%)" },
          to: { clipPath: "circle(130% at 70% 55%)" },
        },
        "roll-in": {
          "0%": { transform: "translateX(115%) rotate(150deg) scale(.75)" },
          "62%": { transform: "translateX(-5%) rotate(-9deg) scale(1.05)" },
          "82%": { transform: "translateX(1.5%) rotate(3deg) scale(.99)" },
          "100%": { transform: "none" },
        },
        "roll-out": {
          "70%": { opacity: 1 },
          "100%": { transform: "translateX(-150%) rotate(-170deg) scale(.6)", opacity: 0 },
        },
        bob: {
          from: { transform: "translateY(1.5%) rotate(-1.5deg)" },
          to: { transform: "translateY(-3%) rotate(2deg)" },
        },
        steam: {
          "0%": { transform: "translateY(35%) scaleX(.6)", opacity: 0 },
          "35%": { opacity: 0.55 },
          "100%": { transform: "translateY(-45%) scaleX(1.7)", opacity: 0 },
        },
        burst: {
          "0%": { transform: "translate(var(--fx), var(--fy)) scale(0) rotate(-220deg)" },
          "60%": {
            transform:
              "translate(calc(var(--fx) * -.22), calc(var(--fy) * -.22)) scale(1.2) rotate(14deg)",
          },
          "100%": { transform: "none" },
        },
        hover: {
          from: { transform: "translateY(12%) rotate(-10deg)" },
          to: { transform: "translateY(-14%) rotate(14deg)" },
        },
        fill: { to: { transform: "scaleX(1)" } },
        marquee: { to: { transform: "translateX(-50%)" } },
        bump: {
          "0%, 100%": { transform: "none" },
          "45%": { transform: "translateY(-3px) rotate(-.8deg)" },
          "70%": { transform: "translateY(1px) rotate(.4deg)" },
        },
        wiggle: {
          "0%, 100%": { transform: "none" },
          "25%": { transform: "rotate(-11deg) scale(1.12)" },
          "60%": { transform: "rotate(9deg) scale(1.14)" },
        },
      },
      animation: {
        fade: "fade .18s ease-out",
        "slide-up": "slide-up .26s cubic-bezier(.2,.8,.2,1)",
        pop: "pop .16s ease-out",
        land: "land .62s cubic-bezier(.3,.7,.3,1) backwards",
        flood: "flood .85s cubic-bezier(.6,0,.2,1)",
        "roll-in": "roll-in .95s cubic-bezier(.25,.75,.35,1) backwards",
        "roll-out": "roll-out .55s cubic-bezier(.6,0,.9,.5) forwards",
        bob: "bob 2.6s ease-in-out infinite alternate",
        steam: "steam 3s ease-out infinite",
        burst: "burst .8s cubic-bezier(.2,.7,.3,1) backwards",
        hover: "hover 2.8s ease-in-out infinite alternate",
        fill: "fill 5s linear forwards",
        marquee: "marquee 44s linear infinite",
        bump: "bump .42s ease-in-out infinite",
        wiggle: "wiggle .55s ease-in-out",
      },
    },
  },
  plugins: [],
};
