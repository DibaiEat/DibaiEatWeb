import "@/styles/base.css";
import "@/styles/scrollbar.css";
import "@/styles/toast.css";
import { jakarta } from "@/core/fonts";
import { SITE_URL } from "@/core/site";
import { CustomerShell } from "@/customer/shell";

export const dynamic = "force-dynamic"; // every answer carries its own security nonce (src/proxy.js)

const description =
  "Order food online in Dibai (डिबाई), Bulandshahr, Uttar Pradesh 203393. Local restaurants, live order tracking and cash on delivery.";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "DEat: food delivery in Dibai, Bulandshahr", template: "%s | DEat" },
  description,
  applicationName: "DEat",
  manifest: "/site.webmanifest",
  icons: { icon: "/favicon.png", apple: "/icon.png" },
  openGraph: {
    type: "website",
    siteName: "DEat",
    title: "DEat: food delivery in Dibai, Bulandshahr",
    description,
    images: ["/icon.png"],
  },
};
export const viewport = { themeColor: "#FFF3EE", viewportFit: "cover" };

export default function Layout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body className="font-sans">
        <CustomerShell>{children}</CustomerShell>
      </body>
    </html>
  );
}
