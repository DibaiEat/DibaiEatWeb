/**
 * A food emoji for a category, cuisine or dish name, so tiles look alive before anyone has uploaded a
 * photo. First matching rule wins. Plain Unicode (no image files), all widely supported on Android and iOS.
 */
const RULES = [
  [/momo|dumpling|samosa|kachori|chaat|snack/i, "🥟"],
  [/burger/i, "🍔"],
  [/pizza/i, "🍕"],
  [/fries|chips|fast ?food/i, "🍟"],
  [/sandwich|toast/i, "🥪"],
  [/roll|wrap|shawarma|kathi/i, "🌯"],
  [/biryani|pulao|rice|thali|meal|curry|dal\b|paneer|north indian|masala/i, "🍛"],
  [/noodle|chow|chinese|manchurian|hakka|pasta/i, "🍜"],
  [/dosa|idli|south indian|uttapam|sambar/i, "🥘"],
  [/chicken|tandoor|kebab|tikka/i, "🍗"],
  [/cake|pastry|bakery/i, "🎂"],
  [/ice ?cream|kulfi|gelato/i, "🍦"],
  [/sweet|mithai|dessert|gulab|jalebi|halwa|laddu/i, "🍰"],
  [/coffee|tea\b|chai/i, "☕"],
  [/drink|beverage|juice|shake|soda|lassi|cola|cold|mocktail/i, "🥤"],
  [/salad|healthy/i, "🥗"],
];

export function foodEmoji(name) {
  const text = String(name ?? "");
  for (const [pattern, emoji] of RULES) if (pattern.test(text)) return emoji;
  return "🍽️";
}
