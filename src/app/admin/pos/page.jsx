import Pos from "@/admin/pages/Pos.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "POS" };

export default function Page() {
  return (
    <AdminPage path="/pos">
      <Pos />
    </AdminPage>
  );
}
