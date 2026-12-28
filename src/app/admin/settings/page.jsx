import Settings from "@/admin/pages/Settings.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <AdminPage path="/settings">
      <Settings />
    </AdminPage>
  );
}
