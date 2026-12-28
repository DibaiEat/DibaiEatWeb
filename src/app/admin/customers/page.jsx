import Customers from "@/admin/pages/Customers.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Customers" };

export default function Page() {
  return (
    <AdminPage path="/customers">
      <Customers />
    </AdminPage>
  );
}
