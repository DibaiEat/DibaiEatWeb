import Payouts from "@/admin/pages/Payouts.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Payouts" };

export default function Page() {
  return (
    <AdminPage path="/payouts">
      <Payouts />
    </AdminPage>
  );
}
