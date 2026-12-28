import Restaurants from "@/admin/pages/Restaurants.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Restaurants" };

export default function Page() {
  return (
    <AdminPage path="/restaurants">
      <Restaurants />
    </AdminPage>
  );
}
