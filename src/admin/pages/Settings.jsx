"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button, Card, Field, Input, PageHeader, QueryState, Select } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";

const rupees = (paise) => String(paise / 100);
const toPaise = (r) => Math.round(Number(r) * 100);

function Section({ title, hint, onSave, children }) {
  const save = useAction(onSave, { done: "Saved. Applied immediately." });
  return (
    <Card title={title} className="mb-5">
      {hint ? <p className="mb-3 text-sm text-muted">{hint}</p> : null}
      {children}
      <div className="mt-2 flex justify-end">
        <Button loading={save.busy} onClick={() => save.run()}>
          Save
        </Button>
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
        title="Tax (VAT / GST)"
        onSave={() => put({ taxRateBps: Math.round(Number(f.tax) * 100) })}
      >
        <div className="max-w-xs">
          {field("Tax rate (%)", "tax", { hint: "charged on items after discounts" })}
        </div>
      </Section>

      <Section
        title="Delivery fee"
        hint="Fixed: one flat fee. Distance: base fee + per-km after the free km. Flexible: a fee per distance band."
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
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label="Mode">
            {(id) => (
              <Select id={id} value={f.mode} onChange={set("mode")}>
                <option value="fixed">Fixed</option>
                <option value="distance">Distance based</option>
                <option value="flexible">Flexible (bands)</option>
              </Select>
            )}
          </Field>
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
            <span className="mb-1 block text-sm font-medium text-muted">Bands</span>
            {f.tiers.map((t, i) => (
              <div key={i} className="mb-2 flex items-center gap-2">
                <span className="text-sm text-muted">up to</span>
                <Input
                  className="w-24"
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
                <span className="text-sm text-muted">km: ₹</span>
                <Input
                  className="w-24"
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
                  onClick={() => setF((x) => ({ ...x, tiers: x.tiers.filter((_, j) => j !== i) }))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              variant="secondary"
              onClick={() => setF((x) => ({ ...x, tiers: [...x.tiers, { uptoKm: "", fee: "" }] }))}
            >
              Add band
            </Button>
          </div>
        ) : null}
      </Section>

      <Section
        title="Driver dispatch"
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
            hint: "drivers farther than this get no offer",
          })}
          {field("Offer time (seconds)", "offer", { hint: "10-300" })}
          {field("Drivers to try", "attempts", { hint: "then the order waits for you" })}
        </div>
      </Section>

      <Section
        title="Payment methods"
        hint="Online payment also needs the Razorpay keys on the server."
        onSave={() => put({ paymentMethods: f.pay })}
      >
        <div className="flex flex-wrap gap-6">
          {[
            ["cod", "Cash on delivery"],
            ["wallet", "DEat wallet"],
            ["razorpay", "Online (UPI / cards)"],
          ].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={f.pay[k]}
                onChange={(e) => setF((x) => ({ ...x, pay: { ...x.pay, [k]: e.target.checked } }))}
              />
              {label}
            </label>
          ))}
        </div>
      </Section>

      <Section
        title="Currency and timezone"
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
          {field("Timezone", "tz", {
            inputMode: "text",
            hint: "e.g. Asia/Kolkata; sets the report day boundaries",
          })}
        </div>
      </Section>
    </>
  );
}
