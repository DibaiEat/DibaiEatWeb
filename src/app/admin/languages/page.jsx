import Languages from "@/admin/pages/Languages.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Languages" };

export default function Page() {
  return (
    <AdminPage path="/languages">
      <Languages />
    </AdminPage>
  );
}
