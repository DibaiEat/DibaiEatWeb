import Drivers from "@/admin/pages/Drivers.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Drivers" };

export default function Page() {
  return (
    <AdminPage path="/drivers">
      <Drivers />
    </AdminPage>
  );
}
