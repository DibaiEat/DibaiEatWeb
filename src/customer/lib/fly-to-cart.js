/** The way of a dish into the cart: a bow from one point to the other, as steps for an animation. */
export function bow(from, to, steps = 24) {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(160, Math.max(50, far * 0.25));
  const top = {
    // nearly straight up or down (a phone): swing out to the side, or it is no bow
    x: from.x + (to.x - from.x) * 0.4 + (Math.abs(to.x - from.x) < 150 ? 150 : 0),
    y: Math.max(8, Math.min(from.y, to.y) - lift), // it must not leave the screen at the top
  };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const on = (axis) =>
      (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * top[axis] + t ** 2 * to[axis];
    return { x: on("x"), y: on("y"), t };
  });
}

const middle = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
const onScreen = (box) => {
  const { x, y } = middle(box);
  return box.width > 0 && x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;
};

/** The cart that is on the screen right now: in the header, in the tab bar or in the bar of a menu. */
const cartOnScreen = () =>
  [...document.querySelectorAll("[data-cart]")].find((el) => onScreen(el.getBoundingClientRect()));

/** What flies: the picture of the dish, or its emoji when there is no picture. */
function makeFlyer(img, emoji, size) {
  const el = document.createElement(img ? "img" : "span");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    left: "0",
    top: "0",
    zIndex: "80", // over a sheet that is closing, under a question
    width: `${size}px`,
    height: `${size}px`,
    maxWidth: "none",
    pointerEvents: "none",
    willChange: "transform",
  });
  if (!img) {
    el.textContent = emoji;
    Object.assign(el.style, {
      fontSize: `${size * 0.8}px`,
      lineHeight: `${size}px`,
      textAlign: "center",
    });
    return el;
  }
  el.src = img.currentSrc || img.src;
  el.alt = "";
  // a photo becomes a round plate; our drawings are cut out already
  const photo = getComputedStyle(img).objectFit === "cover";
  Object.assign(
    el.style,
    photo
      ? {
          objectFit: "cover",
          borderRadius: "50%",
          border: "3px solid #fff",
          boxShadow: "0 10px 24px rgb(90 20 0 / 0.35)",
        }
      : { objectFit: "contain", filter: "drop-shadow(0 10px 10px rgb(90 20 0 / 0.35))" },
  );
  return el;
}

/**
 * The dish flies into the cart, and the cart hops when it lands. Call it in the same moment as the dish is
 * added: `button` is what was pressed, `box` the element with the dish's picture (its card, if not given).
 * Only decoration: nothing waits for it, and with "reduce motion" nothing flies.
 */
export function flyToCart(button, { emoji, box = button?.closest("[data-dish]") } = {}) {
  if (!button || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const found = box?.querySelector("img");
  const img = found?.naturalWidth > 0 ? found : null;
  // Measured now: after this the button turns into a stepper, or the sheet closes.
  const picture = img?.getBoundingClientRect();
  const start = picture && onScreen(picture) ? picture : button.getBoundingClientRect();
  const size = start === picture ? Math.min(150, Math.max(64, picture.height)) : 64;
  const from = middle(start);
  const flyer = makeFlyer(img, emoji, size);

  // The bar at the bottom of a menu only appears with the first dish, so look for the cart after that.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const cart = cartOnScreen();
      if (!cart) return;
      const to = middle(cart.getBoundingClientRect());
      const small = 26 / size;
      const frames = bow(from, to).map(({ x, y, t }) => ({
        transform: `translate(${x - size / 2}px, ${y - size / 2}px) scale(${1 + (small - 1) * t ** 1.5}) rotate(${t * 24}deg)`,
        opacity: t > 0.9 ? 1 - (t - 0.9) * 6 : 1,
      }));
      document.body.append(flyer);
      const far = Math.hypot(to.x - from.x, to.y - from.y);
      const flight = flyer.animate(frames, {
        duration: Math.min(900, 520 + far * 0.35),
        easing: "cubic-bezier(.45,.05,.6,1)",
        fill: "both",
      });
      flight.oncancel = () => flyer.remove();
      flight.onfinish = () => {
        flyer.remove();
        // `scale` on its own leaves the transforms of the button as they are
        cart.animate(
          { scale: ["1", "1.28", "0.92", "1.06", "1"] },
          { duration: 420, easing: "ease-out" },
        );
      };
    }),
  );
}
