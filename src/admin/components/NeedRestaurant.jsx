import { Link } from "@/admin/router";
import { useAuth } from "../state/auth.jsx";
import { Empty, Loading } from "./ui.jsx";

/** Shown by the pages that work on ONE restaurant (menu, POS) until there is one to work on. */
export default function NeedRestaurant({ loading }) {
  const { isSuperAdmin } = useAuth();
  if (loading) return <Loading />;
  return (
    <div className="mx-auto max-w-xl pt-10">
      <div className="rounded-2xl border border-line bg-card shadow-sm shadow-black/[0.03]">
        <Empty
          icon="store"
          action={
            isSuperAdmin ? (
              <Link
                to="/restaurants"
                className="inline-flex h-9 items-center rounded-full bg-brand-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-brand-700"
              >
                Add a restaurant
              </Link>
            ) : null
          }
        >
          {isSuperAdmin
            ? "There is no restaurant to work on yet. Add one first, then come back here."
            : "You are not linked to a restaurant yet. Ask a DEat admin to add you to one."}
        </Empty>
      </div>
    </div>
  );
}
