import Orders from "@/admin/pages/Orders.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Orders" };

export default function Page() {
  return (
    <AdminPage path="/orders">
      <Orders />
    </AdminPage>
  );
}
