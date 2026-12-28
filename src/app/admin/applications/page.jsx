import Applications from "@/admin/pages/Applications.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Applications" };

export default function Page() {
  return (
    <AdminPage path="/applications">
      <Applications />
    </AdminPage>
  );
}
