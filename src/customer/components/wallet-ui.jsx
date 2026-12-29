import { useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Link } from "@/native/router";
import { formatMoney } from "@/customer/lib/format";

/** The pink "Current Wallet Balance" card, with an "Add Money" button. */
export function BalanceCard({ paise, action = true, href = "/wallet-add", label, icon = "add" }) {
  const t = useT();
  return (
    <div className="relative isolate mx-4 mb-5 flex flex-wrap items-center gap-3 overflow-hidden rounded-[28px] bg-[linear-gradient(110deg,#7C0909,#C8151B)] px-[clamp(14px,4.5vw,20px)] py-4 text-white shadow-[0_14px_30px_rgba(120,10,10,.22)] md:px-8 md:py-6">
      <svg
        viewBox="0 0 1000 160"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 -z-10 h-full w-full"
      >
        <path fill="#E9480F" d="M420 160C560 150 640 90 760 70 860 54 930 60 1000 20V160Z" />
        <path fill="#FF9A2E" d="M560 160C680 152 740 110 830 98 900 88 950 92 1000 64V160Z" />
        <path fill="#FFC21A" d="M700 160C780 156 830 136 890 128 940 122 970 124 1000 108V160Z" />
      </svg>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFC21A] min-[360px]:h-14 min-[360px]:w-14">
        <Ionicons name="wallet" size={28} color="#7C0909" />
      </span>
      <div className="shrink grow-[999] basis-auto">
        <p className="text-[13px] font-semibold whitespace-nowrap text-white/90 md:text-[15px]">
          {t("customer.walletBalance")}
        </p>
        <p className="lean whitespace-nowrap pr-1 text-[clamp(25px,7.6vw,32px)] font-extrabold leading-tight md:text-[40px]">
          {formatMoney(paise)}
        </p>
      </div>
      {action ? (
        <Link
          href={href}
          className="flex grow items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white px-4 py-3 md:grow-0 text-[15px] font-extrabold text-brand-700 shadow-lg shadow-black/15 transition-transform hover:scale-105 active:scale-95 md:px-7 md:text-[17px]"
        >
          <Ionicons name={icon} size={20} color="#B3191E" />
          {label ?? t("customer.addMoney")}
        </Link>
      ) : null}
    </div>
  );
}
