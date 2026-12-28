import Support from "@/admin/pages/Support.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Support chat" };

export default function Page() {
  return (
    <AdminPage path="/support">
      <Support />
    </AdminPage>
  );
}
