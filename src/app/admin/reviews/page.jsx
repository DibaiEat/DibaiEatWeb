import Reviews from "@/admin/pages/Reviews.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Reviews" };

export default function Page() {
  return (
    <AdminPage path="/reviews">
      <Reviews />
    </AdminPage>
  );
}
