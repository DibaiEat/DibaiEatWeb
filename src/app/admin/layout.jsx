import "@/admin/admin.css";
import "@/styles/scrollbar.css";
import "@/styles/toast.css";
import { AdminShell } from "@/admin/shell";
import { jakarta } from "@/core/fonts";
import { SITE_URL } from "@/core/site";

export const dynamic = "force-dynamic"; // every answer carries its own security nonce (src/proxy.js)

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "DEat Admin", template: "%s | DEat Admin" },
  icons: { icon: "/favicon.png" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport = { viewportFit: "cover" };

export default function Layout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
