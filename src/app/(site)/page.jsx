import { HydrationBoundary } from "@tanstack/react-query";
import { JsonLd } from "@/core/json-ld";
import { SITE_URL } from "@/core/site";
import Home from "@/customer/screens/home";
import { homeData } from "@/customer/server";

export const metadata = { alternates: { canonical: "/" } };
// the bar of the phone's browser continues the red stage
export const viewport = { themeColor: "#D8201C", viewportFit: "cover" };

const names = { name: "DEat", alternateName: ["DibaiEat", "Dibai Eat", "dibaieat.com"] };

export default async function Page() {
  return (
    <HydrationBoundary state={await homeData()}>
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${SITE_URL}/#website`,
              ...names,
              url: `${SITE_URL}/`,
              inLanguage: ["en", "hi"],
              publisher: { "@id": `${SITE_URL}/#organization` },
            },
            {
              "@type": "Organization",
              "@id": `${SITE_URL}/#organization`,
              ...names,
              url: `${SITE_URL}/`,
              logo: `${SITE_URL}/icon.png`,
              image: `${SITE_URL}/og.jpg`,
              areaServed: {
                "@type": "City",
                name: "Dibai",
                containedInPlace: {
                  "@type": "AdministrativeArea",
                  name: "Bulandshahr, Uttar Pradesh, India",
                },
              },
            },
          ],
        }}
      />
      <Home />
    </HydrationBoundary>
  );
}
