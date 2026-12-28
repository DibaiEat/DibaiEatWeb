import { Link, useLocation } from "@/admin/router";
import { Stand } from "@/core/stand";
import { RedWord } from "../components/brand.jsx";
import { Icon } from "../components/icons.jsx";
import { useAuth } from "../state/auth.jsx";

/** An address that leads nowhere (an old or mistyped link). */
export default function NotFound() {
  const { user, isSuperAdmin } = useAuth();
  const { pathname } = useLocation();
  const home = user?.role === "store_manager" ? "/orders" : "/";
  return (
    <section className="mx-auto grid min-h-[70dvh] max-w-5xl items-center gap-6 py-6 text-center lg:grid-cols-2 lg:text-left">
      <Stand
        art="scooter"
        beside={["burger", "fries"]}
        className="mx-auto w-full max-w-[300px] lg:order-2 lg:max-w-[460px]"
      />
      <div className="min-w-0">
        <p className="lean text-6xl font-extrabold text-[#FF9A2E] md:text-8xl">404</p>
        <h1 className="lean relative isolate mt-2 text-[32px] font-extrabold leading-[1.2] text-title md:text-[46px]">
          This page is not on the <RedWord>menu</RedWord>
        </h1>
        <p className="mt-3 max-w-full break-words text-base text-muted">
          There is nothing at <span className="font-semibold text-ink">{pathname}</span>. The link
          may be old or typed wrong.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3 lg:justify-start">
          <Link
            to={home}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-bold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-700"
          >
            <Icon name={home === "/" ? "home" : "orders"} className="h-4 w-4" />
            {home === "/" ? "Go to Dashboard" : "Go to Orders"}
          </Link>
          {isSuperAdmin ? (
            <Link
              to="/support"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#FFC21A] px-6 text-sm font-bold text-[#2A0F0A] hover:bg-[#FFB300]"
            >
              <Icon name="chat" className="h-4 w-4" />
              Support chat
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
