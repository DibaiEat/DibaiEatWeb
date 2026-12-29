import { useT } from "@/core/i18n";
import { BRAND, BigButton, Panel } from "@/core/partner-ui";
import { Stand } from "@/core/stand";
import { Switch } from "@/native";
import { Ionicons } from "@/native/icons";
import { formatMoney } from "@/driver/lib/format";

/** The white pill with the online switch. */
export function OnlineSwitch({ online, disabled, onChange }) {
  const t = useT();
  return (
    <div className="flex shrink-0 items-center rounded-full border border-ink-100 bg-white px-3 py-1.5">
      <span
        className={`mr-2 text-[13px] font-extrabold ${online ? "text-green-700" : "text-ink-500"}`}
      >
        {online ? t("customer.online") : t("partner.offline")}
      </span>
      <Switch
        value={online}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: "#16A34A" }}
        accessibilityLabel={t("customer.online")}
      />
    </div>
  );
}

/** No delivery right now: waiting for one, or a big button to start. */
export function WaitingCard({ online, approved, busy, onGoOnline }) {
  const t = useT();
  return (
    <Panel className="mb-3 items-center justify-center !p-6 lg:mb-0 lg:h-full">
      <div className="relative">
        {online ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-[14%] bottom-[2%] top-[10%] rounded-full bg-green-200 opacity-60 motion-safe:animate-ping [animation-duration:2.4s]"
          />
        ) : null}
        <Stand
          art={online ? "deliver" : "scooter"}
          className={`w-[190px] lg:w-[230px] ${online ? "" : "opacity-80 grayscale-[.5]"}`}
        />
      </div>
      <p className="lean mt-5 text-center text-[23px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[27px]">
        {t(online ? "partner.youAreOnline" : "partner.youAreOffline")}
      </p>
      <p className="mt-1.5 max-w-[420px] text-center text-[15px] leading-snug text-ink-700">
        {!approved
          ? t("partner.youWillSeeDeliveriesHereOnce")
          : online
            ? t("partner.waitingForTheNextDeliveryKeep")
            : t("partner.goOnlineToStartReceivingDeliveries")}
      </p>
      {approved && !online ? (
        <div className="mt-5 flex w-full max-w-[340px] flex-col">
          <BigButton title={t("partner.goOnline")} loading={busy} onPress={onGoOnline} />
        </div>
      ) : null}
    </Panel>
  );
}

/** Pickup -> Deliver -> Complete. */
export function Steps({ at }) {
  const t = useT();
  const steps = [
    { label: t("partner.pickup"), icon: "storefront" },
    { label: t("partner.deliver"), icon: "bicycle" },
    { label: t("partner.complete"), icon: "checkmark" },
  ];
  return (
    <ol className="mb-4 flex lg:mb-5">
      {steps.map(({ label, icon }, i) => {
        const on = i <= at;
        return (
          <li
            key={label}
            aria-current={i === at ? "step" : undefined}
            className="relative flex flex-1 flex-col items-center"
          >
            {i > 0 ? (
              <span
                aria-hidden="true"
                className={`absolute right-1/2 top-[18px] h-1 w-full ${on ? "bg-brand-600" : "bg-[#F3DFC4]"}`}
              />
            ) : null}
            <span
              className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-4 border-surface ${on ? "bg-brand-600 text-white" : "bg-[#F3DFC4] text-[#8A5A2B]"}`}
            >
              <Ionicons name={i < at ? "checkmark" : icon} size={18} />
            </span>
            <span
              className={`mt-0.5 text-center text-[13px] ${on ? "font-extrabold text-ink-900" : "text-ink-500"}`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The way of a delivery: from the restaurant to the customer, under each other with a line between. */
export function Route({ stops }) {
  return (
    <ol className="flex flex-col">
      {stops.map((s, i) => (
        <li key={s.icon} className="relative flex gap-3 pb-4 last:pb-0">
          {i < stops.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-[19px] top-10 border-l-2 border-dashed border-[#F1B79F]"
            />
          ) : null}
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${s.done ? "bg-green-100" : "bg-brand-50"}`}
          >
            <Ionicons
              name={s.done ? "checkmark" : s.icon}
              size={20}
              color={s.done ? "#15803D" : BRAND}
            />
          </span>
          <div className="min-w-0 self-center">
            <p className="break-words text-[16px] font-extrabold leading-snug text-ink-900">
              {s.title}
            </p>
            {s.text ? (
              <p className="break-words text-[13px] leading-snug text-ink-500">{s.text}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Whether there is money to take from the customer. The one thing a rider must never get wrong. */
export function Collect({ paise, big = false }) {
  const t = useT();
  const cash = paise > 0;
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl font-extrabold ${cash ? "bg-[#FFE7A8] text-[#5C3A00]" : "bg-green-100 text-green-800"} ${big ? "p-4 text-[17px] leading-snug lg:text-[19px]" : "px-3.5 py-2.5 text-[14px] leading-snug"}`}
    >
      <Ionicons name={cash ? "cash" : "checkmark-circle"} size={big ? 26 : 20} />
      <p className="min-w-0">
        {cash
          ? t("partner.collectCash", { collectPaise: formatMoney(paise) })
          : t("partner.alreadyPaidOnlineDoNotCollect")}
      </p>
    </div>
  );
}
