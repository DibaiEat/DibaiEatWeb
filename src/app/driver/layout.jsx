import "@/styles/base.css";
import "@/styles/scrollbar.css";
import "@/styles/toast.css";
import { jakarta } from "@/core/fonts";
import { shareCard, SITE_URL } from "@/core/site";
import { DriverShell } from "@/driver/shell";

export const dynamic = "force-dynamic"; // every answer carries its own security nonce (src/proxy.js)

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "DEat Delivery", template: "%s | DEat Delivery" },
  description: "Deliver with DEat.",
  ...shareCard({
    title: "DEat Delivery",
    description: "Deliver with DEat.",
    path: "/driver",
  }),
  manifest: "/driver.webmanifest",
  icons: { icon: "/favicon.png", apple: "/icon.png" },
  robots: { index: false },
};
export const viewport = { themeColor: "#FFFFFF", viewportFit: "cover" };

export default function Layout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body className="font-sans">
        <DriverShell>{children}</DriverShell>
      </body>
    </html>
  );
}
