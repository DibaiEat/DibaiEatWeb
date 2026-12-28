import Dashboard from "@/admin/pages/Dashboard.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Dashboard" };

export default function Page() {
  return (
    <AdminPage path="/">
      <Dashboard />
    </AdminPage>
  );
}
