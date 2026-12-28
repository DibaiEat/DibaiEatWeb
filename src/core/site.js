import "server-only";

const LIVE = "https://www.dibaieat.com";

/** This website's own address, for links in search results and shared messages. */
export const SITE_URL = (() => {
  try {
    return new URL(process.env.SITE_URL).origin;
  } catch {
    return process.env.NODE_ENV === "production" ? LIVE : "http://localhost:3000";
  }
})();

const SHARE_IMAGE = {
  url: "/og.jpg",
  width: 1200,
  height: 630,
  alt: "DEat (DibaiEat): delicious food at your doorstep, food delivery in Dibai",
};

/** The card WhatsApp, Facebook, X... show when somebody sends a link. */
export const shareCard = ({ title, description, path, image }) => {
  const images = [image ?? SHARE_IMAGE];
  return {
    openGraph: {
      type: "website",
      siteName: "DEat",
      locale: "en_IN",
      url: path,
      title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
};

/** Everything a public page tells search engines and shared links about itself. */
export const pageMeta = ({ title, description, path, image }) => ({
  title,
  description,
  alternates: { canonical: path },
  ...shareCard({ title, description, path, image }),
});
