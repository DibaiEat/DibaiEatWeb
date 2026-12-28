import Catalog from "@/admin/pages/Catalog.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Categories and banners" };

export default function Page() {
  return (
    <AdminPage path="/catalog">
      <Catalog />
    </AdminPage>
  );
}
