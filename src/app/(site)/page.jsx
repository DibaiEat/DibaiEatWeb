import { HydrationBoundary } from "@tanstack/react-query";
import { SITE_URL } from "@/core/site";
import Home from "@/customer/screens/home";
import { homeData } from "@/customer/server";

export const metadata = { alternates: { canonical: "/" } };
// the bar of the phone's browser continues the red stage
export const viewport = { themeColor: "#D8201C", viewportFit: "cover" };

export default async function Page() {
  return (
    <HydrationBoundary state={await homeData()}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", name: "DEat", alternateName: "DibaiEat", url: SITE_URL },
              {
                "@type": "Organization",
                name: "DEat",
                alternateName: "DibaiEat",
                url: SITE_URL,
                logo: `${SITE_URL}/icon.png`,
                areaServed: {
                  "@type": "City",
                  name: "Dibai",
                  containedInPlace: "Bulandshahr, Uttar Pradesh, India",
                },
              },
            ],
          }),
        }}
      />
      <Home />
    </HydrationBoundary>
  );
}
