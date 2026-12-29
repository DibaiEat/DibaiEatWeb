"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MapView } from "../components/Map.jsx";
import { Icon } from "../components/icons.jsx";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Notice,
  PageHeader,
  QueryState,
  SearchBox,
  Select,
  Table,
  Tabs,
  Who,
  errorMessage,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAttention } from "../lib/attention.js";
import { PAYMENT_LABELS, STATUS_LABELS, ago, dateTime, money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useAuth } from "../state/auth.jsx";
import { useScope } from "../state/scope.jsx";

// What a person can do next. The API enforces the same state machine.
const ADMIN_NEXT = {
  placed: ["accepted", "rejected", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["cancelled"],
  driver_assigned: ["ready", "cancelled"],
  picked_up: ["delivered", "cancelled"],
};
const STAFF_NEXT = {
  placed: ["accepted", "rejected"],
  accepted: ["preparing"],
  preparing: ["ready"],
};
const NEEDS_REASON = ["rejected", "cancelled", "delivered"];
const ACTION_LABEL = {
  accepted: "Accept",
  rejected: "Reject",
  preparing: "Start preparing",
  ready: "Mark ready",
  delivered: "Mark delivered (without code)",
  cancelled: "Cancel order",
};

/** The next step of an order that needs no reason and no choice: one tap in the list. */
const QUICK = {
  placed: ["accepted", "Accept"],
  accepted: ["preparing", "Start preparing"],
  preparing: ["ready", "Mark ready"],
};
/** A new order that nobody has accepted for five minutes. */
const isLate = (o) => o.status === "placed" && Date.now() - new Date(o.placedAt) > 5 * 60_000;

const FILTERS = [
  { value: "", label: "All" },
  { value: "placed", label: "New" },
  { value: "accepted", label: "Accepted" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "driver_assigned", label: "Rider coming" },
  { value: "picked_up", label: "On the way" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
];

const STEPS = [
  ["placed", "New", "orders"],
  ["accepted", "Accepted", "check"],
  ["preparing", "Preparing", "menu"],
  ["ready", "Ready", "bag"],
  ["picked_up", "On the way", "scooter"],
  ["delivered", "Delivered", "home"],
];
/** How far a delivery has come. */
function Steps({ status }) {
  const at = STEPS.findIndex(([key]) => key === (status === "driver_assigned" ? "ready" : status));
  if (at < 0) return null;
  return (
    <ol className="mb-5 mt-1 flex">
      {STEPS.map(([key, label, icon], i) => {
        const on = i <= at;
        return (
          <li
            key={key}
            aria-current={i === at ? "step" : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center"
          >
            {i > 0 ? (
              <span
                aria-hidden="true"
                className={`absolute right-1/2 top-4 h-1 w-full ${on ? "bg-brand-600" : "bg-[#F3DFC4] dark:bg-line"}`}
              />
            ) : null}
            <span
              className={`relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border-4 border-card ${on ? "bg-brand-600 text-white" : "bg-[#F3DFC4] text-[#8A5A2B] dark:bg-line dark:text-muted"}`}
            >
              <Icon name={i < at ? "check" : icon} className="h-4 w-4" />
            </span>
            <span
              className={`text-center text-[11px] leading-tight md:text-[13px] ${on ? "font-extrabold text-ink" : "text-faint"}`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const onMap = (p) => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude);

/** Restaurant, customer and rider of an order that is still going on. */
function orderPlaces(o) {
  if (o.orderType === "pos" || ["delivered", "cancelled", "rejected"].includes(o.status)) return [];
  return [
    { id: "r", kind: "restaurant", label: o.restaurant?.name, ...pos(o.restaurant) },
    { id: "h", kind: "home", label: "Customer", ...pos(o.deliveryAddress) },
    { id: "d", kind: "rider", label: "Rider", ...pos(o.driver?.location) },
  ].filter(onMap);
}
const pos = (p) => (onMap(p) ? { latitude: p.latitude, longitude: p.longitude } : {});

const CallLink = ({ phone }) =>
  phone ? (
    <a
      href={`tel:${phone}`}
      className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-line px-4 text-sm font-extrabold text-brand-600 hover:border-brand-600"
    >
      <Icon name="phone" className="h-4 w-4" /> Call
    </a>
  ) : null;

function OrderDetail({ order, base, isAdmin, onChanged, onClose }) {
  const [reason, setReason] = useState("");
  const [driverId, setDriverId] = useState("");
  const [note, setNote] = useState(order.adminNote ?? "");
  const next = (isAdmin ? ADMIN_NEXT : STAFF_NEXT)[order.status] ?? [];

  const drivers = useQuery({
    queryKey: ["drivers"],
    queryFn: () => api.get("/v1/admin/drivers"),
    enabled: isAdmin && order.status === "ready",
  });
  const freeDrivers = (drivers.data?.drivers ?? []).filter(
    (d) => d.status === "approved" && d.isOnline && !d.activeOrder,
  );

  // Taking an order back from a rider also needs a reason.
  const takeBack = order.status === "driver_assigned";
  const needsReason = (s) => NEEDS_REASON.includes(s) || (takeBack && s === "ready");
  const change = useAction(
    async (status) => {
      if (needsReason(status) && reason.trim().length < 2)
        throw new Error("Please enter a reason first.");
      await api.post(`${base}/status`, {
        status,
        ...(needsReason(status) ? { reason: reason.trim() } : {}),
      });
    },
    { onDone: onChanged },
  );
  const assign = useAction(async () => api.post(`${base}/assign-driver`, { driverId }), {
    onDone: onChanged,
  });
  const saveNote = useAction(async () => api.patch(base, { adminNote: note.trim() || null }), {
    onDone: onChanged,
  });
  const places = useMemo(() => orderPlaces(order), [order]);

  return (
    <Modal title={`Order #${order.orderNumber}`} onClose={onClose} wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(order.status)}>{STATUS_LABELS[order.status] ?? order.status}</Badge>
        <Badge>{PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}</Badge>
        <Badge tone={statusTone(order.paymentStatus)}>{order.paymentStatus}</Badge>
        {order.orderType === "pos" ? <Badge tone="brand">In-store</Badge> : null}
        <span className="text-sm text-muted">{dateTime(order.placedAt)}</span>
      </div>
      {order.orderType === "pos" ? null : <Steps status={order.status} />}
      {order.orderType !== "pos" && next.length > 0 ? (
        <Card title="What to do next" className="mb-4 !bg-bg !shadow-none">
          {order.status === "picked_up" ? (
            <p className="mb-3 text-sm text-muted">
              Use these only when the rider cannot finish: ask the customer first. Cancelling
              refunds an order that was already paid to the customer&apos;s wallet.
            </p>
          ) : null}
          {next.some(needsReason) ? (
            <Field
              label={
                order.status === "picked_up" || takeBack
                  ? "Reason (required)"
                  : "Reason (required to reject or cancel)"
              }
            >
              {(id) => (
                <Input
                  id={id}
                  value={reason}
                  maxLength={200}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Item out of stock"
                />
              )}
            </Field>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {next.map((s) => (
              <Button
                key={s}
                variant={["rejected", "cancelled"].includes(s) ? "danger" : "primary"}
                loading={change.busy}
                onClick={() => change.run(s)}
              >
                {takeBack && s === "ready" ? "Take back from rider" : ACTION_LABEL[s]}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}

      {isAdmin && order.status === "ready" ? (
        <Card title="Send a rider yourself" className="mb-4 !bg-bg !shadow-none">
          <div className="flex gap-2">
            <Select
              aria-label="Rider"
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
            >
              <option value="">Choose a free rider…</option>
              {freeDrivers.map((d) => (
                <option key={d.userId} value={d.userId}>
                  {d.name ?? d.userId.slice(0, 8)} · {d.vehicleType}
                </option>
              ))}
            </Select>
            <Button disabled={!driverId} loading={assign.busy} onClick={() => assign.run()}>
              Assign
            </Button>
          </div>
          {freeDrivers.length === 0 ? (
            <p className="mt-2 text-xs text-muted">No rider is online and free right now.</p>
          ) : null}
        </Card>
      ) : null}

      {places.length > 1 ? (
        <div className="mb-4">
          <MapView markers={places} height={230} />
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Items">
          {order.items?.map((i) => (
            <div key={i.id} className="py-1 text-sm">
              <div className="flex justify-between">
                <span className="text-ink">
                  {i.quantity} × {i.name}
                  {i.variantName ? ` (${i.variantName})` : ""}
                </span>
                <span className="text-muted">{money(i.lineTotalPaise)}</span>
              </div>
              {i.addons?.length ? (
                <div className="text-xs text-faint">
                  + {i.addons.map((a) => `${a.name} ×${a.qty}`).join(", ")}
                </div>
              ) : null}
              {i.note ? <div className="text-xs italic text-amber-700">“{i.note}”</div> : null}
            </div>
          ))}
          <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-sm">
            <div className="flex justify-between text-muted">
              <span>Items</span>
              <span>{money(order.subtotalPaise)}</span>
            </div>
            {order.discountPaise > 0 ? (
              <div className="flex justify-between text-muted">
                <span>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                <span>-{money(order.discountPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-muted">
              <span>Delivery</span>
              <span>{money(order.deliveryFeePaise)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Tax</span>
              <span>{money(order.taxPaise)}</span>
            </div>
            <div className="flex justify-between pt-1 text-lg font-extrabold text-ink">
              <span>Total</span>
              <span>{money(order.totalPaise)}</span>
            </div>
          </div>
          {order.commission ? (
            <div className="mt-3 space-y-0.5 rounded-2xl bg-bg p-3 text-sm">
              <div className="flex justify-between gap-3 font-bold text-ink">
                <span>DEat&apos;s commission ({order.commission.commissionBps / 100}%)</span>
                <span>{money(order.commission.commissionPaise)}</span>
              </div>
              <div className="flex justify-between gap-3 text-muted">
                <span>Restaurant gets</span>
                <span>{money(order.commission.earnedPaise)}</span>
              </div>
              <p className="text-xs text-faint">
                {order.commission.final
                  ? "Counted when the order was delivered."
                  : "Counted once the order is delivered."}
              </p>
            </div>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card title="Customer">
            <div className="flex items-center justify-between gap-3">
              <Who
                name={order.deliveryAddress?.contactName ?? "Customer"}
                sub={order.deliveryAddress?.contactPhone}
              />
              <CallLink phone={order.deliveryAddress?.contactPhone} />
            </div>
            {order.deliveryAddress?.line1 ? (
              <p className="mt-3 flex gap-2 text-sm text-muted">
                <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                {[
                  order.deliveryAddress.line1,
                  order.deliveryAddress.line2,
                  order.deliveryAddress.landmark,
                  order.deliveryAddress.city,
                  order.deliveryAddress.pincode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
            {order.customerNote ? (
              <p className="mt-3 rounded-2xl bg-[#FFF3DC] p-3 text-sm font-bold text-[#5C3A00]">
                “{order.customerNote}”
              </p>
            ) : null}
          </Card>
          {order.driver ? (
            <Card title="Rider">
              <div className="flex items-center justify-between gap-3">
                <Who
                  name={order.driver.name ?? "Rider"}
                  sub={[order.driver.vehicleType, order.driver.vehicleNumber]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <CallLink phone={order.driver.phone} />
              </div>
              {order.driver.location ? (
                <p className="mt-2 text-xs text-muted">
                  Last position {dateTime(order.driver.location.at)}
                </p>
              ) : null}
            </Card>
          ) : null}
          <Card title="History">
            <ul className="space-y-1 text-sm">
              {order.history?.map((h, i) => (
                <li key={`${h.to}-${i}`} className="flex justify-between gap-4 text-muted">
                  <span>
                    {STATUS_LABELS[h.to] ?? h.to}
                    {h.by ? ` · ${h.by.replaceAll("_", " ")}` : ""}
                    {h.note ? ` · ${h.note}` : ""}
                  </span>
                  <span className="shrink-0 text-faint">{dateTime(h.at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {isAdmin ? (
        <Card title="Internal note (never shown to the customer)" className="mt-4">
          <div className="flex gap-2">
            <Input
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Customer called, refund promised"
            />
            <Button variant="secondary" loading={saveNote.busy} onClick={() => saveNote.run()}>
              Save
            </Button>
          </div>
        </Card>
      ) : null}
    </Modal>
  );
}

const customerOf = (o) =>
  o.customer?.name ??
  o.deliveryAddress?.contactName ??
  (o.orderType === "pos" ? "In-store sale" : "—");

export default function Orders() {
  const { isSuperAdmin } = useAuth();
  const scope = useScope();
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ status: "", type: "", q: "" });
  const [scopeTab, setScopeTab] = useState("active");
  const [openId, setOpenId] = useState(null);
  const restaurantId = scope.current?.id;

  const list = useQuery({
    queryKey: ["orders", isSuperAdmin ? filters : { scopeTab, restaurantId }],
    queryFn: () =>
      isSuperAdmin
        ? api.get("/v1/admin/orders", {
            status: filters.status,
            type: filters.type,
            q: filters.q.trim().length >= 2 ? filters.q.trim() : undefined,
          })
        : api.get(`/v1/restaurants/${restaurantId}/orders`, { scope: scopeTab }),
    enabled: isSuperAdmin || Boolean(restaurantId),
    refetchInterval: 10_000, // new orders appear without a refresh
  });

  const base = isSuperAdmin
    ? `/v1/admin/orders/${openId}`
    : `/v1/restaurants/${restaurantId}/orders/${openId}`;
  const detail = useQuery({
    queryKey: ["order", openId],
    queryFn: () => api.get(base),
    enabled: Boolean(openId),
    refetchInterval: 10_000,
  });
  const step = useAction(
    async (o, status) =>
      api.post(
        isSuperAdmin
          ? `/v1/admin/orders/${o.id}/status`
          : `/v1/restaurants/${restaurantId}/orders/${o.id}/status`,
        { status },
      ),
    { onDone: () => refresh() },
  );
  const attention = useAttention();
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["orders"] });
    await qc.invalidateQueries({ queryKey: ["order"] });
    await qc.invalidateQueries({ queryKey: ["attention"] });
  };

  const rows = list.data?.orders ?? [];
  const columns = [
    {
      key: "orderNumber",
      header: "Order",
      render: (o) => (
        <div className="flex items-center gap-3">
          <Avatar
            square
            name={o.restaurantName ?? scope.current?.name}
            src={
              isSuperAdmin
                ? scope.restaurants.find((r) => r.id === o.restaurantId)?.logoUrl
                : scope.current?.logoUrl
            }
          />
          <div className="min-w-0">
            <p className="whitespace-nowrap font-extrabold leading-snug">#{o.orderNumber}</p>
            <p
              className={`text-[13px] leading-snug ${isLate(o) ? "font-bold text-red-600 dark:text-red-400" : "text-muted"}`}
            >
              {ago(o.placedAt)}
            </p>
            <p className="break-words text-[13px] leading-snug text-muted md:hidden">
              {[isSuperAdmin ? o.restaurantName : null, customerOf(o)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
      ),
    },
    ...(isSuperAdmin
      ? [
          {
            key: "restaurant",
            header: "Restaurant",
            phone: "hide",
            render: (o) => (
              <>
                <p className="font-semibold">{o.restaurantName ?? "—"}</p>
                <p className="hidden text-[13px] text-muted lg:max-xl:block">{customerOf(o)}</p>
              </>
            ),
          },
        ]
      : []),
    {
      key: "customer",
      header: "Customer",
      phone: "hide",
      // on a small laptop below the name of the restaurant
      className: isSuperAdmin ? "lg:max-xl:hidden" : "",
      render: (o) => customerOf(o),
    },
    {
      key: "payment",
      header: "Payment",
      phone: "hide",
      className: "lg:max-xl:hidden", // no room beside the menu; it is in the window of the order
      render: (o) => (
        <>
          <p>{PAYMENT_LABELS[o.paymentMethod] ?? o.paymentMethod}</p>
          <p className="text-[13px] capitalize text-muted">{o.paymentStatus}</p>
        </>
      ),
    },
    {
      key: "total",
      header: "Total",
      phone: "side",
      className: "text-right",
      render: (o) => <span className="text-[16px] font-extrabold">{money(o.totalPaise)}</span>,
    },
    {
      key: "status",
      header: "Status",
      phone: "tag",
      render: (o) => (
        <Badge tone={statusTone(o.status)}>{STATUS_LABELS[o.status] ?? o.status}</Badge>
      ),
    },
    {
      key: "next",
      header: "",
      phone: "tag",
      className: "text-right max-md:ml-auto",
      render: (o) => {
        const [to, label] = (o.orderType !== "pos" && QUICK[o.status]) || [];
        if (to)
          return (
            <Button
              disabled={step.busy}
              onClick={(e) => {
                e.stopPropagation();
                step.run(o, to);
              }}
            >
              {label}
            </Button>
          );
        // choosing a rider happens in the window of the order, which a click on the row opens
        return isSuperAdmin && o.status === "ready" ? (
          <Button variant="secondary">Send a rider</Button>
        ) : (
          <Icon name="arrow" className="inline h-5 w-5 text-faint max-md:hidden" />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle={isSuperAdmin ? "Every order on the platform" : scope.current?.name}
        actions={
          isSuperAdmin ? null : (
            <Tabs
              value={scopeTab}
              onChange={setScopeTab}
              options={[
                { value: "active", label: "Active" },
                { value: "history", label: "History" },
              ]}
            />
          )
        }
      />

      {isSuperAdmin ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Tabs
            value={filters.status}
            onChange={(status) => setFilters({ ...filters, status })}
            options={FILTERS.map((x) => ({
              ...x,
              count:
                x.value === "placed"
                  ? attention?.newOrders
                  : x.value === "ready"
                    ? attention?.awaitingDriver
                    : 0,
            }))}
          />
          <div className="flex w-full gap-3 md:w-auto">
            <SearchBox
              aria-label="Search"
              placeholder="Order number…"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              className="min-w-0 flex-1 md:!w-60"
            />
            <Select
              aria-label="Type"
              className="!w-32 shrink-0 !rounded-full md:!w-40"
              value={filters.type}
              onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            >
              <option value="">All types</option>
              <option value="delivery">Delivery</option>
              <option value="pos">In-store</option>
            </Select>
          </div>
        </div>
      ) : null}

      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={rows}
            onRowClick={(o) => setOpenId(o.id)}
            rowClass={(o) =>
              isLate(o) ? "bg-[#FFF5F1] shadow-[inset_4px_0_0_#D8201C] dark:bg-brand-700/15" : ""
            }
            empty="No orders to show. New orders appear here the moment customers place them."
            emptyIcon="orders"
          />
        </QueryState>
      </Card>

      {openId ? (
        detail.data?.order ? (
          <OrderDetail
            order={detail.data.order}
            base={base}
            isAdmin={isSuperAdmin}
            onChanged={refresh}
            onClose={() => setOpenId(null)}
          />
        ) : (
          <Modal title="Order" onClose={() => setOpenId(null)}>
            {detail.isError ? (
              <Notice>{errorMessage(detail.error)}</Notice>
            ) : (
              <p className="text-sm text-muted">Loading…</p>
            )}
          </Modal>
        )
      ) : null}
    </>
  );
}
