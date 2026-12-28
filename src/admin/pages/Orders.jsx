"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MapView } from "../components/Map.jsx";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Notice,
  PageHeader,
  QueryState,
  Select,
  Table,
  Tabs,
  errorMessage,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { PAYMENT_LABELS, STATUS_LABELS, dateTime, money } from "../lib/format.js";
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
      {places.length > 1 ? (
        <div className="mb-4">
          <MapView markers={places} height={240} />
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
            <div className="flex justify-between font-bold text-ink">
              <span>Total</span>
              <span>{money(order.totalPaise)}</span>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Customer">
            <p className="text-sm text-ink">{order.deliveryAddress?.contactName ?? "-"}</p>
            {order.deliveryAddress?.contactPhone ? (
              <p className="text-sm text-muted">{order.deliveryAddress.contactPhone}</p>
            ) : null}
            {order.deliveryAddress?.line1 ? (
              <p className="text-sm text-muted">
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
              <p className="mt-1 text-sm italic text-amber-700">“{order.customerNote}”</p>
            ) : null}
          </Card>
          {order.driver ? (
            <Card title="Delivery partner">
              <p className="text-sm text-ink">{order.driver.name ?? "Driver"}</p>
              <p className="text-xs text-muted">
                {[order.driver.vehicleType, order.driver.vehicleNumber].filter(Boolean).join(" · ")}
              </p>
              {order.driver.phone ? (
                <a className="text-sm text-brand-600" href={`tel:${order.driver.phone}`}>
                  {order.driver.phone}
                </a>
              ) : null}
              {order.driver.location ? (
                <p className="mt-1 text-xs text-muted">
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

      {order.orderType !== "pos" && next.length > 0 ? (
        <Card title="Actions" className="mt-4">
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
        <Card title="Assign a delivery partner manually" className="mt-4">
          <div className="flex gap-2">
            <Select
              aria-label="Driver"
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
            >
              <option value="">Choose an online, free driver…</option>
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
            <p className="mt-2 text-xs text-muted">No driver is online and free right now.</p>
          ) : null}
        </Card>
      ) : null}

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
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["orders"] });
    await qc.invalidateQueries({ queryKey: ["order"] });
  };

  const rows = list.data?.orders ?? [];
  const columns = [
    {
      key: "orderNumber",
      header: "Order",
      render: (o) => <span className="font-semibold">#{o.orderNumber}</span>,
    },
    ...(isSuperAdmin
      ? [{ key: "restaurant", header: "Restaurant", render: (o) => o.restaurantName ?? "-" }]
      : []),
    {
      key: "customer",
      header: "Customer",
      render: (o) => o.customer?.name ?? o.deliveryAddress?.contactName ?? "-",
    },
    {
      key: "status",
      header: "Status",
      render: (o) => (
        <Badge tone={statusTone(o.status)}>{STATUS_LABELS[o.status] ?? o.status}</Badge>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (o) => (
        <span className="text-muted">
          {PAYMENT_LABELS[o.paymentMethod] ?? o.paymentMethod} · {o.paymentStatus}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      render: (o) => <span className="font-semibold">{money(o.totalPaise)}</span>,
    },
    {
      key: "placed",
      header: "Placed",
      render: (o) => <span className="whitespace-nowrap text-muted">{dateTime(o.placedAt)}</span>,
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
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="w-48">
            <Select
              aria-label="Status"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            >
              <option value="">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-56">
            <Select
              aria-label="Type"
              value={filters.type}
              onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            >
              <option value="">Delivery + in-store</option>
              <option value="delivery">Delivery</option>
              <option value="pos">In-store (POS)</option>
            </Select>
          </div>
          <div className="w-56">
            <Input
              aria-label="Search"
              placeholder="Search order number…"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </div>
      ) : null}

      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={rows}
            onRowClick={(o) => setOpenId(o.id)}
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
