import Coupons from "@/admin/pages/Coupons.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Coupons" };

export default function Page() {
  return (
    <AdminPage path="/coupons">
      <Coupons />
    </AdminPage>
  );
}
