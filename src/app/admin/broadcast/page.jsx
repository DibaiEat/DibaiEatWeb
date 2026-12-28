import Broadcast from "@/admin/pages/Broadcast.jsx";
import { AdminPage } from "@/admin/shell";

export const metadata = { title: "Push broadcast" };

export default function Page() {
  return (
    <AdminPage path="/broadcast">
      <Broadcast />
    </AdminPage>
  );
}
