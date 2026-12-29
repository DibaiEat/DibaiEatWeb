"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Icon } from "../components/icons.jsx";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  RunBadge,
  Select,
  Switch,
  SwitchRow,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime, money, runState, toLocalInput } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

const rupees = (paise) => (paise ? String(paise / 100) : "");

/**
 * Add a coupon, or (with `coupon`) change its rules. The code, the kind of discount, its value and its
 * restaurant stay as they are: customers may already have been promised them.
 */
function CouponForm({ coupon: c, onClose, onDone, restaurants }) {
  const [f, setF] = useState({
    code: c?.code ?? "",
    description: c?.description ?? "",
    discountType: c?.discountType ?? "percent",
    value: "10",
    maxDiscount: rupees(c?.maxDiscountPaise),
    minOrder: rupees(c?.minOrderPaise),
    usageLimit: c?.usageLimit ? String(c.usageLimit) : "",
    perUser: String(c?.perUserLimit ?? 1),
    restaurantId: "",
    startsAt: toLocalInput(c?.startsAt),
    endsAt: toLocalInput(c?.endsAt),
    isPublic: c?.isPublic ?? false,
  });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const create = useAction(
    async () => {
      if (c)
        return api.patch(`/v1/admin/coupons/${c.id}`, {
          description: f.description.trim() || null,
          isPublic: f.isPublic,
          perUserLimit: Number(f.perUser) || 1,
          minOrderPaise: Math.round(Number(f.minOrder || 0) * 100),
          usageLimit: f.usageLimit ? Number(f.usageLimit) : null,
          startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null,
          endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
          ...(f.discountType === "percent"
            ? {
                maxDiscountPaise: f.maxDiscount ? Math.round(Number(f.maxDiscount) * 100) : null,
              }
            : {}),
        });
      const value =
        f.discountType === "percent" ? Number(f.value) : Math.round(Number(f.value) * 100);
      return api.post("/v1/admin/coupons", {
        code: f.code.trim(),
        discountType: f.discountType,
        isPublic: f.isPublic,
        value,
        perUserLimit: Number(f.perUser) || 1,
        minOrderPaise: Math.round(Number(f.minOrder || 0) * 100),
        ...(f.description.trim() ? { description: f.description.trim() } : {}),
        ...(f.discountType === "percent" && f.maxDiscount
          ? { maxDiscountPaise: Math.round(Number(f.maxDiscount) * 100) }
          : {}),
        ...(f.usageLimit ? { usageLimit: Number(f.usageLimit) } : {}),
        ...(f.restaurantId ? { restaurantId: f.restaurantId } : {}),
        ...(f.startsAt ? { startsAt: new Date(f.startsAt).toISOString() } : {}),
        ...(f.endsAt ? { endsAt: new Date(f.endsAt).toISOString() } : {}),
      });
    },
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );

  return (
    <Modal title={c ? `Edit · ${c.code}` : "New coupon"} onClose={onClose}>
      {c ? null : (
        <Field label="Code" hint="3-20 letters or digits. Customers type it in any case.">
          {(id) => <Input id={id} value={f.code} onChange={set("code")} placeholder="DIWALI50" />}
        </Field>
      )}
      <Field label="Description">
        {(id) => <Input id={id} value={f.description} onChange={set("description")} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {c ? null : (
          <>
            <Field label="Type">
              {(id) => (
                <Select id={id} value={f.discountType} onChange={set("discountType")}>
                  <option value="percent">Percent off</option>
                  <option value="flat">Flat amount off</option>
                </Select>
              )}
            </Field>
            <Field label={f.discountType === "percent" ? "Percent (1-100)" : "Amount (₹)"}>
              {(id) => (
                <Input id={id} inputMode="decimal" value={f.value} onChange={set("value")} />
              )}
            </Field>
          </>
        )}
        {f.discountType === "percent" ? (
          <Field label="Maximum discount (₹)" hint="optional cap">
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                value={f.maxDiscount}
                onChange={set("maxDiscount")}
              />
            )}
          </Field>
        ) : null}
        <Field label="Minimum order (₹)">
          {(id) => (
            <Input id={id} inputMode="decimal" value={f.minOrder} onChange={set("minOrder")} />
          )}
        </Field>
        <Field label="Total uses" hint="empty = unlimited">
          {(id) => (
            <Input id={id} inputMode="numeric" value={f.usageLimit} onChange={set("usageLimit")} />
          )}
        </Field>
        <Field label="Uses per customer">
          {(id) => (
            <Input id={id} inputMode="numeric" value={f.perUser} onChange={set("perUser")} />
          )}
        </Field>
        <Field label="Starts">
          {(id) => (
            <Input id={id} type="datetime-local" value={f.startsAt} onChange={set("startsAt")} />
          )}
        </Field>
        <Field label="Ends">
          {(id) => (
            <Input id={id} type="datetime-local" value={f.endsAt} onChange={set("endsAt")} />
          )}
        </Field>
      </div>
      {c ? null : (
        <Field label="Restaurant">
          {(id) => (
            <Select id={id} value={f.restaurantId} onChange={set("restaurantId")}>
              <option value="">All restaurants</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <SwitchRow
        className="mb-4"
        title="Show it to customers"
        hint="Under Coupons & Offers. Off: only people who are given the code can use it."
        checked={f.isPublic}
        onChange={(isPublic) => setF((s) => ({ ...s, isPublic }))}
      />
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={create.busy} onClick={() => create.run()}>
          {c ? "Save" : "Create"}
        </Button>
      </div>
    </Modal>
  );
}

export default function Coupons() {
  const qc = useQueryClient();
  const scope = useScope();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const nameOf = (id) => scope.restaurants.find((r) => r.id === id)?.name ?? "One restaurant";
  const list = useQuery({ queryKey: ["coupons"], queryFn: () => api.get("/v1/admin/coupons") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["coupons"] });
  const toggle = useAction(
    async (c) => api.patch(`/v1/admin/coupons/${c.id}`, { isActive: !c.isActive }),
    { onDone: refresh },
  );

  const coupons = list.data?.coupons ?? [];
  const add = (
    <Button onClick={() => setCreating(true)}>
      <Icon name="plus" className="h-4 w-4" /> New coupon
    </Button>
  );
  return (
    <>
      <PageHeader title="Coupons" subtitle="Codes that give customers a discount" actions={add} />
      <QueryState query={list}>
        {coupons.length === 0 ? (
          <Card>
            <Empty icon="ticket" action={add}>
              No coupons yet. Create a code to give customers a discount.
            </Empty>
          </Card>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-3 md:gap-5">
            {coupons.map((c) => {
              const percent = c.discountType === "percent";
              const running = runState(c) === "active";
              return (
                <li
                  key={c.id}
                  className="flex overflow-hidden rounded-[24px] border border-line bg-card shadow-soft dark:shadow-none"
                >
                  {/* the stub of the ticket */}
                  <div
                    className={`relative flex w-20 shrink-0 min-[360px]:w-[104px] flex-col items-center justify-center px-2 text-center text-white xl:w-32 ${running ? "bg-[linear-gradient(160deg,#B80F14,#F04423)]" : "bg-[#7A6E68]"}`}
                  >
                    <span className="lean text-[26px] font-extrabold leading-none md:text-3xl">
                      {percent ? `${c.value}%` : money(c.value)}
                    </span>
                    <span className="mt-1 text-sm font-extrabold">OFF</span>
                    {percent && c.maxDiscountPaise ? (
                      <span className="mt-1.5 text-xs">up to {money(c.maxDiscountPaise)}</span>
                    ) : null}
                    <span
                      aria-hidden="true"
                      className="absolute -right-2 inset-y-3 border-r-[6px] border-dotted border-card"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col p-4 pl-5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-all rounded-lg border-2 border-dashed border-brand-600 bg-brand-50 px-2.5 py-1 font-mono text-[15px] font-bold text-brand-700 dark:bg-bg dark:text-brand-100">
                        {c.code}
                      </span>
                      <Switch
                        label={`${c.code} on`}
                        checked={c.isActive}
                        disabled={toggle.busy}
                        onChange={() => toggle.run(c)}
                      />
                    </div>
                    {c.description ? (
                      <p className="mt-2 break-words text-sm font-bold text-ink">{c.description}</p>
                    ) : null}
                    <p className="mt-1 text-[13px] leading-snug text-muted">
                      {[
                        c.minOrderPaise ? `Orders from ${money(c.minOrderPaise)}` : "Any order",
                        c.restaurantId ? `only at ${nameOf(c.restaurantId)}` : "all restaurants",
                        c.startsAt && new Date(c.startsAt) > new Date()
                          ? `from ${dateTime(c.startsAt)}`
                          : null,
                        c.endsAt ? `until ${dateTime(c.endsAt)}` : "no end date",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <RunBadge state={runState(c)} />
                      {/* a coupon that is off, over or used up is not shown to anybody */}
                      {c.isPublic && runState(c) !== "active" ? null : (
                        <Badge tone={c.isPublic ? "brand" : "neutral"}>
                          {c.isPublic ? "Customers see it" : "Code only"}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                      <div className="min-w-0 flex-1 text-[13px] text-muted">
                        Used <b className="text-ink">{c.usedCount}</b>
                        {c.usageLimit ? ` of ${c.usageLimit}` : " times"}
                        {c.usageLimit ? (
                          <span className="mt-1 block h-2 max-w-40 overflow-hidden rounded-full bg-bg ring-1 ring-line">
                            <span
                              className="block h-full rounded-full bg-brand-600"
                              style={{
                                width: `${Math.min(100, (c.usedCount / c.usageLimit) * 100)}%`,
                              }}
                            />
                          </span>
                        ) : null}
                      </div>
                      <Button variant="secondary" onClick={() => setEditing(c)}>
                        <Icon name="edit" className="h-4 w-4" /> Edit
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
      {creating ? (
        <CouponForm
          restaurants={scope.restaurants}
          onClose={() => setCreating(false)}
          onDone={refresh}
        />
      ) : null}
      {editing ? (
        <CouponForm
          coupon={editing}
          restaurants={scope.restaurants}
          onClose={() => setEditing(null)}
          onDone={refresh}
        />
      ) : null}
    </>
  );
}
