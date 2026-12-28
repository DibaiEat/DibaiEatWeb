import Menu from "@/admin/pages/Menu.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Menu and stock" };

export default function Page() {
  return (
    <AdminPage path="/menu">
      <Menu />
    </AdminPage>
  );
}
