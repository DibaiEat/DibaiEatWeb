"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Button,
  Card,
  Choice,
  Field,
  Input,
  PageHeader,
  QueryState,
  SwitchRow,
} from "../components/ui.jsx";
import { Icon } from "../components/icons.jsx";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";

const rupees = (paise) => String(paise / 100);
const toPaise = (r) => Math.round(Number(r) * 100);

/** What it is on the left, its fields on the right (below it on a phone). */
function Section({ icon, title, hint, onSave, children }) {
  const save = useAction(onSave, { done: "Saved. Applied immediately." });
  return (
    <Card className="mb-3 md:mb-5">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        <div className="flex gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-bg">
            <Icon name={icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="lean text-lg font-extrabold leading-tight text-title md:text-[21px]">
              {title}
            </h2>
            <p className="mt-1 text-sm text-muted">{hint}</p>
          </div>
        </div>
        <div>
          {children}
          <div className="flex justify-end">
            <Button
              className="max-md:w-full"
              aria-label={`Save: ${title}`}
              loading={save.busy}
              onClick={() => save.run()}
            >
              Save
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function Settings() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.get("/v1/admin/settings"),
    // A refresh would overwrite what is being typed.
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });
  const s = query.data?.settings;
  const [f, setF] = useState(null);

  useEffect(() => {
    if (!s) return;
    setF({
      tax: String(s.taxRateBps / 100),
      cur: s.currency.code,
      sym: s.currency.symbol,
      tz: s.timezone,
      mode: s.delivery.mode,
      fixed: rupees(s.delivery.fixedPaise),
      base: rupees(s.delivery.basePaise),
      perKm: rupees(s.delivery.perKmPaise),
      freeKm: String(s.delivery.freeKm),
      maxKm: String(s.delivery.maxKm),
      tiers: s.delivery.tiers.map((t) => ({ uptoKm: String(t.uptoKm), fee: rupees(t.feePaise) })),
      radius: String(s.dispatch.radiusKm),
      offer: String(s.dispatch.offerSeconds),
      attempts: String(s.dispatch.maxAttempts),
      pay: { ...s.paymentMethods },
    });
  }, [s]);

  const put = async (body) => {
    const res = await api.put("/v1/admin/settings", body);
    await qc.invalidateQueries({ queryKey: ["settings"] });
    return res;
  };

  if (!f) return <QueryState query={query}>{null}</QueryState>;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const field = (label, key, props = {}) => (
    <Field label={label} hint={props.hint}>
      {(id) => <Input id={id} inputMode="decimal" value={f[key]} onChange={set(key)} {...props} />}
    </Field>
  );

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Changes apply to new orders immediately and are recorded in the audit log"
      />

      <Section
        icon="percent"
        title="Tax (GST)"
        hint="Added to the food, after discounts."
        onSave={() => put({ taxRateBps: Math.round(Number(f.tax) * 100) })}
      >
        <div className="max-w-xs">{field("Tax rate (%)", "tax")}</div>
      </Section>

      <Section
        icon="scooter"
        title="Delivery fee"
        hint="One fee for everyone, a fee that grows with every km, or a fee for each distance."
        onSave={() =>
          put({
            delivery: {
              mode: f.mode,
              fixedPaise: toPaise(f.fixed),
              basePaise: toPaise(f.base),
              perKmPaise: toPaise(f.perKm),
              freeKm: Number(f.freeKm),
              maxKm: Number(f.maxKm),
              tiers: f.tiers.map((t) => ({ uptoKm: Number(t.uptoKm), feePaise: toPaise(t.fee) })),
            },
          })
        }
      >
        <Choice
          label="How it is counted"
          className="!grid-cols-3"
          value={f.mode}
          onChange={(mode) => setF((x) => ({ ...x, mode }))}
          options={[
            { value: "fixed", label: "Fixed" },
            { value: "distance", label: "Per km" },
            { value: "flexible", label: "By distance" },
          ]}
        />
        <div className="grid gap-x-4 sm:grid-cols-2">
          {field("Maximum distance (km)", "maxKm", { hint: "orders beyond this are refused" })}
          {f.mode === "fixed" ? field("Fixed fee (₹)", "fixed") : null}
          {f.mode === "distance" ? (
            <>
              {field("Base fee (₹)", "base")}
              {field("Per km (₹)", "perKm")}
              {field("Free km", "freeKm")}
            </>
          ) : null}
        </div>
        {f.mode === "flexible" ? (
          <div className="mb-2">
            <span className="mb-1.5 block text-sm font-bold text-ink">Fee for each distance</span>
            {f.tiers.map((t, i) => (
              <div key={i} className="mb-2 flex items-center gap-2">
                <span className="shrink-0 text-sm text-muted">Up to</span>
                <Input
                  aria-label="Up to how many km"
                  className="min-w-0 flex-1 sm:!w-24 sm:flex-none"
                  inputMode="decimal"
                  value={t.uptoKm}
                  onChange={(e) =>
                    setF((x) => ({
                      ...x,
                      tiers: x.tiers.map((y, j) =>
                        j === i ? { ...y, uptoKm: e.target.value } : y,
                      ),
                    }))
                  }
                />
                <span className="shrink-0 text-sm text-muted">km: ₹</span>
                <Input
                  aria-label="Fee (₹)"
                  className="min-w-0 flex-1 sm:!w-24 sm:flex-none"
                  inputMode="decimal"
                  value={t.fee}
                  onChange={(e) =>
                    setF((x) => ({
                      ...x,
                      tiers: x.tiers.map((y, j) => (j === i ? { ...y, fee: e.target.value } : y)),
                    }))
                  }
                />
                <Button
                  variant="ghost"
                  className="shrink-0 !px-2.5"
                  aria-label="Remove this distance"
                  onClick={() => setF((x) => ({ ...x, tiers: x.tiers.filter((_, j) => j !== i) }))}
                >
                  <Icon name="x" className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="secondary"
              onClick={() => setF((x) => ({ ...x, tiers: [...x.tiers, { uptoKm: "", fee: "" }] }))}
            >
              <Icon name="plus" className="h-4 w-4" /> Add a distance
            </Button>
          </div>
        ) : null}
      </Section>

      <Section
        icon="pin"
        title="Finding a rider"
        hint="A ready order is offered to the nearest free riders, one after the other."
        onSave={() =>
          put({
            dispatch: {
              radiusKm: Number(f.radius),
              offerSeconds: Number(f.offer),
              maxAttempts: Number(f.attempts),
            },
          })
        }
      >
        <div className="grid gap-x-4 sm:grid-cols-3">
          {field("Search radius (km)", "radius", {
            hint: "riders farther away get no offer",
          })}
          {field("Offer time (seconds)", "offer", { hint: "10-300" })}
          {field("Riders to try", "attempts", { hint: "then the order waits for you" })}
        </div>
      </Section>

      <Section
        icon="wallet"
        title="Payment methods"
        hint="Online payment also needs the Razorpay keys on the server."
        onSave={() => put({ paymentMethods: f.pay })}
      >
        <div className="mb-4 space-y-2">
          {[
            ["cod", "Cash on delivery"],
            ["wallet", "DEat wallet"],
            ["razorpay", "Online (UPI / cards)"],
          ].map(([k, label]) => (
            <SwitchRow
              key={k}
              title={label}
              checked={Boolean(f.pay[k])}
              onChange={(on) => setF((x) => ({ ...x, pay: { ...x.pay, [k]: on } }))}
            />
          ))}
        </div>
      </Section>

      <Section
        icon="globe"
        title="Currency and time zone"
        hint="The time zone decides when a day starts in the reports."
        onSave={() =>
          put({
            currency: { code: f.cur.trim().toUpperCase(), symbol: f.sym.trim() },
            timezone: f.tz.trim(),
          })
        }
      >
        <div className="grid gap-x-4 sm:grid-cols-3">
          {field("Currency code", "cur", { inputMode: "text", maxLength: 3 })}
          {field("Symbol", "sym", { inputMode: "text", maxLength: 4 })}
          {field("Time zone", "tz", {
            inputMode: "text",
            hint: "e.g. Asia/Kolkata",
          })}
        </div>
      </Section>
    </>
  );
}
