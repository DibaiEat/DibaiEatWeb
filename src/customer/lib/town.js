/** Where we start when nothing is known about the visitor: the town this service is made for. */
export const HOME_TOWN = {
  lat: Number(process.env.NEXT_PUBLIC_DEFAULT_LAT) || 28.2115,
  lng: Number(process.env.NEXT_PUBLIC_DEFAULT_LNG) || 78.2631,
  city: process.env.NEXT_PUBLIC_DEFAULT_CITY || "Dibai",
  pincode: process.env.NEXT_PUBLIC_DEFAULT_PINCODE ?? "203393",
};

/** The town in the letters of the language: our own town is "डिबाई" in Hindi, others stay as typed. */
export const cityName = (city, code) =>
  code === "hi" && /^(dibai|debai)$/i.test(city?.trim() ?? "") ? "डिबाई" : city;
