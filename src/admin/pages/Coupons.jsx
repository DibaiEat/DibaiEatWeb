"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  RunBadge,
  Select,
  Table,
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
      <label className="mb-5 mt-1 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={f.isPublic}
          onChange={(e) => setF((s) => ({ ...s, isPublic: e.target.checked }))}
        />
        Show this coupon to customers in the app (Coupons &amp; Offers). Off = only people who are
        given the code can use it.
      </label>
      <div className="flex justify-end gap-2">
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

  const columns = [
    {
      key: "code",
      header: "Code",
      render: (c) => (
        <div>
          <span className="font-mono font-bold">{c.code}</span>
          {c.description ? <div className="text-xs text-muted">{c.description}</div> : null}
          {c.restaurantId ? (
            <div className="text-xs text-muted">Only at {nameOf(c.restaurantId)}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      render: (c) =>
        c.discountType === "percent"
          ? `${c.value}%${c.maxDiscountPaise ? ` (max ${money(c.maxDiscountPaise)})` : ""}`
          : money(c.value),
    },
    { key: "min", header: "Min order", render: (c) => money(c.minOrderPaise) },
    {
      key: "used",
      header: "Used",
      render: (c) => `${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ""}`,
    },
    {
      key: "valid",
      header: "Valid",
      render: (c) => (
        <span className="text-xs text-muted">
          {c.startsAt ? dateTime(c.startsAt) : "now"} to {c.endsAt ? dateTime(c.endsAt) : "no end"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <div className="flex flex-wrap gap-1.5">
          <RunBadge state={runState(c)} />
          <Badge tone={c.isPublic ? "brand" : "neutral"}>
            {c.isPublic ? "Shown in app" : "Code only"}
          </Badge>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (c) => (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setEditing(c)}>
            Edit
          </Button>
          <Button variant="secondary" loading={toggle.busy} onClick={() => toggle.run(c)}>
            {c.isActive ? "Deactivate" : "Activate"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Coupons"
        subtitle="Discount codes: shown in the customer app, or only for people who are given the code"
        actions={<Button onClick={() => setCreating(true)}>New coupon</Button>}
      />
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={list.data?.coupons ?? []}
            empty="No coupons yet. Create a code to give customers a discount."
            emptyIcon="ticket"
            emptyAction={<Button onClick={() => setCreating(true)}>New coupon</Button>}
          />
        </QueryState>
      </Card>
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
