/** Where we start when nothing is known about the visitor: the town this service is made for. */
export const HOME_TOWN = {
  lat: Number(process.env.NEXT_PUBLIC_DEFAULT_LAT) || 28.2115,
  lng: Number(process.env.NEXT_PUBLIC_DEFAULT_LNG) || 78.2631,
  city: process.env.NEXT_PUBLIC_DEFAULT_CITY || "Dibai",
  pincode: process.env.NEXT_PUBLIC_DEFAULT_PINCODE ?? "203393",
};

/** A place name that was typed in small letters only gets its capitals: "new delhi" -> "New Delhi". */
export const tidyPlace = (name) =>
  !name || /[A-Z]/.test(name) ? name : name.replace(/(^|[\s-])[a-z]/g, (x) => x.toUpperCase());

/** The town in the letters of the language: our own town is "डिबाई" in Hindi, others in the letters typed. */
export const cityName = (city, code) =>
  code === "hi" && /^(dibai|debai)$/i.test(city?.trim() ?? "") ? "डिबाई" : tidyPlace(city);
