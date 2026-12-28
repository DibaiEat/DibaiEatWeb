// Artwork that ships with the app: used wherever a category, cuisine or dish has no photo of its own.
// (A photo uploaded in the admin always wins over these.)
export const FOOD_ART = {
  rider: "/food/rider.webp",
  paneer: "/food/paneer.webp",
  biryani: "/food/biryani.webp",
  burger: "/food/burger.webp",
  pizza: "/food/pizza.webp",
  sides: "/food/sides.webp",
  fries: "/food/fries.webp",
  noodles: "/food/noodles.webp",
  thali: "/food/thali.webp",
  sandwich: "/food/sandwich.webp",
  chaat: "/food/chaat.webp",
  dosa: "/food/dosa.webp",
  pasta: "/food/pasta.webp",
  sweets: "/food/sweets.webp",
  samosa: "/food/samosa.webp",
  shake: "/food/shake.webp",
  cola: "/food/cola.webp",
  cafe: "/food/cafe.webp",
  roll: "/food/roll.webp",
};

/** The same four dishes, large and sharp: for the stage of the home page. Phones get the "-sm" file. */
export const BIG_ART = {
  burger: "/food/big/burger.webp",
  pizza: "/food/big/pizza.webp",
  biryani: "/food/big/biryani.webp",
  paneer: "/food/big/paneer.webp",
};

/** What an <img> of one of them needs, so that a phone does not download the picture for a big screen. */
export const bigArt = (key) => ({
  src: BIG_ART[key],
  srcSet: `${BIG_ART[key].replace(".webp", "-sm.webp")} 900w, ${BIG_ART[key]} 1400w`,
  sizes: "(max-width: 767px) 74vw, 740px",
});

/** Which picture fits which words. The first match wins, so the particular comes before the general. */
const MATCHES = [
  [/biryani|pulao|\brice\b/i, "biryani"],
  [/burger|fast food/i, "burger"],
  [/pizza/i, "pizza"],
  [/thali|\bmeals?\b|haveli|dhaba/i, "thali"],
  [/sandwich|toast/i, "sandwich"],
  [/\brolls?\b|wrap|frankie/i, "roll"],
  [/noodle|chow ?mein|chinese|hakka/i, "noodles"],
  [/pasta|italian|macaroni/i, "pasta"],
  [/dosa|south indian|idli|uttapam/i, "dosa"],
  [/chaat|golgappa|pani puri|tikki/i, "chaat"],
  [/samosa|snack|pakora|kachori/i, "samosa"],
  [/sweet|dessert|gulab|mithai|halwai/i, "sweets"],
  [/fries/i, "fries"],
  [/\bsides\b/i, "sides"],
  [/cold drink|cola|coke|pepsi|sprite|soda|soft drink/i, "cola"],
  [/shake|lassi|smoothie|beverage/i, "shake"],
  [/cafe|café|coffee|cappuccino|cake|bakery/i, "cafe"],
  [/paneer|curry|masala|north indian|\bdal\b/i, "paneer"],
];

/**
 * The artwork that fits a name, or null (the caller then shows a food emoji).
 * Pass `veg` (true / false) for a dish so the picture never contradicts its veg mark: every picture shows
 * vegetarian food, so none is put on a dish that is marked non-vegetarian.
 * Without `veg` (a category or cuisine tile) every picture may be used.
 */
export function foodImage(name, { veg } = {}) {
  if (veg === false) return null;
  const found = MATCHES.find(([words]) => words.test(String(name ?? "")));
  return found ? FOOD_ART[found[1]] : null;
}

/**
 * The first covers of six restaurants were cut out of a design drawing: small, blurred and not their real
 * shops. They are not shown. A photo uploaded in the admin has another name, so it appears at once.
 */
const DRAWN_COVERS =
  /\/(the-pizza-hub_1lfTLH6jY|hotel-tr-haveli_NLnSPcAdQ|mr-halwai_mAqNF4auS|crispy-crust_NNsrf8JI0|skydeep-cafe-and-restaurant_XCLTt1NHI|silver-spoon_vZ7wuE4OY)\.webp/;

/** The photo a restaurant uploaded, or null. */
export function coverOf(restaurant) {
  const url = restaurant?.coverUrl ?? restaurant?.logoUrl ?? null;
  return url && !DRAWN_COVERS.test(url) ? url : null;
}

const PLATES = ["#FFD36B", "#FFB59E", "#A9DFB8", "#F6BFDB", "#FFC48C", "#B5D8F5"];

/** For a restaurant without a photo: food it is known for, on a colour that stays the same for it. */
export function coverArt(restaurant) {
  const name = restaurant?.name ?? "";
  const words = [name, ...(restaurant?.cuisines ?? [])];
  const sum = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  return {
    image: words.map((w) => foodImage(w)).find(Boolean) ?? null,
    color: PLATES[sum % PLATES.length],
  };
}
