"use client";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Icon } from "../components/icons.jsx";
import {
  Button,
  Card,
  Field,
  Input,
  Kpis,
  Modal,
  PageHeader,
  QueryState,
  Select,
  Table,
  Tabs,
  Who,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { PAYMENT_LABELS, dateTime, money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

const METHODS = { bank: "Bank transfer", upi: "UPI", cash: "Cash" };
const percent = (bps) => `${bps / 100}%`;
const PAGE = 30;

/** Writes down a payment that was made outside the panel: no money moves from here. */
function Pay({ to, onClose, onDone }) {
  const [rupees, setRupees] = useState(String(to.duePaise / 100));
  const [method, setMethod] = useState("bank");
  const [reference, setReference] = useState("");
  const paise = Math.round(Number(rupees) * 100);
  const ok = paise > 0 && paise <= to.duePaise;
  const save = useAction(
    async () =>
      api.post("/v1/admin/settlements/payouts", {
        [to.kind === "rider" ? "driverId" : "restaurantId"]: to.id,
        amountPaise: paise,
        method,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title={`Pay ${to.name ?? "rider"}`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        DEat owes them <b className="text-ink">{money(to.duePaise)}</b>. Send the money first (bank,
        UPI or cash), then save it here. They see it in their app.
      </p>
      <Field label="Amount paid (₹)" hint={ok ? null : `Between ₹0.01 and ${money(to.duePaise)}`}>
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            value={rupees}
            onChange={(e) => setRupees(e.target.value)}
          />
        )}
      </Field>
      <Field label="Paid by">
        {(id) => (
          <Select id={id} value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(METHODS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Reference (optional)" hint="The bank or UPI transaction number">
        {(id) => (
          <Input
            id={id}
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
          />
        )}
      </Field>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!ok} loading={save.busy} onClick={() => save.run()}>
          Save payment
        </Button>
      </div>
    </Modal>
  );
}

/** The commission of one restaurant, or (without `restaurant`) the general one. */
function Commission({ restaurant, generalBps, onClose, onDone }) {
  const [value, setValue] = useState(
    String((restaurant ? restaurant.commissionBps : generalBps) / 100),
  );
  const bps = Math.round(Number(value) * 100);
  const ok = value.trim() !== "" && bps >= 0 && bps <= 5000;
  const save = useAction(
    async () =>
      api.put(
        restaurant
          ? `/v1/admin/settlements/restaurants/${restaurant.id}/commission`
          : "/v1/admin/settlements/commission",
        { commissionBps: bps },
      ),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal
      title={restaurant ? `Commission · ${restaurant.name}` : "Commission for all restaurants"}
      onClose={onClose}
    >
      {restaurant ? null : (
        <p className="mb-3 text-sm text-muted">
          For every restaurant that is on {percent(generalBps)} now, and for new ones. A restaurant
          with a rate of its own keeps it: change that one in the list.
        </p>
      )}
      <Field
        label="DEat's share of the food sales (%)"
        hint="0 to 50. Counts for orders delivered from now on; older orders keep their commission."
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </Field>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!ok} loading={save.busy} onClick={() => save.run()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

const amount = (key, header, bold, className = "") => ({
  key,
  header,
  phone: bold ? "side" : "line",
  className: `text-right ${className}`,
  render: (row) => (
    <span className={bold ? `text-[16px] font-extrabold ${row[key] > 0 ? "" : "text-faint"}` : ""}>
      {money(row[key])}
    </span>
  ),
});

/** Every delivered order: what the food cost, what DEat kept and what the restaurant earned. */
function EachOrder({ restaurants }) {
  const [restaurantId, setRestaurantId] = useState("");
  const list = useInfiniteQuery({
    queryKey: ["settlements", "orders", restaurantId],
    initialPageParam: undefined,
    queryFn: ({ pageParam }) =>
      api.get("/v1/admin/settlements/orders", {
        restaurantId: restaurantId || undefined,
        before: pageParam,
        limit: PAGE,
      }),
    getNextPageParam: (last) => (last.orders.length === PAGE ? last.orders.at(-1).at : undefined),
  });
  return (
    <>
      <Select
        aria-label="Restaurant"
        className="mb-4 !rounded-full md:!w-72"
        value={restaurantId}
        onChange={(e) => setRestaurantId(e.target.value)}
      >
        <option value="">All restaurants</option>
        {restaurants.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </Select>
      <Card>
        <QueryState query={list}>
          <Table
            rows={list.data?.pages.flatMap((p) => p.orders)}
            empty="No delivered orders yet."
            emptyIcon="orders"
            columns={[
              {
                key: "orderNumber",
                header: "Order",
                render: (o) => (
                  <>
                    <p className="font-extrabold">#{o.orderNumber ?? "—"}</p>
                    <p className="text-[13px] text-muted">{o.restaurantName ?? "—"}</p>
                  </>
                ),
              },
              { key: "at", header: "Delivered", render: (o) => dateTime(o.at) },
              {
                key: "paymentMethod",
                header: "Customer paid",
                className: "lg:max-xl:hidden",
                render: (o) => (
                  <span>
                    {money(o.totalPaise ?? 0)}{" "}
                    <span className="text-[13px] text-muted">
                      {PAYMENT_LABELS[o.paymentMethod] ?? o.paymentMethod}
                    </span>
                  </span>
                ),
              },
              amount("salesPaise", "Food sales"),
              amount("earnedPaise", "Restaurant gets"),
              {
                key: "commissionPaise",
                header: "DEat's commission",
                phone: "side",
                className: "text-right",
                render: (o) => (
                  <>
                    <p className="text-[16px] font-extrabold">{money(o.commissionPaise)}</p>
                    <p className="text-[13px] text-muted">{percent(o.commissionBps)}</p>
                  </>
                ),
              },
            ]}
          />
        </QueryState>
      </Card>
      {list.hasNextPage ? (
        <div className="mt-4 flex justify-center">
          <Button
            variant="secondary"
            loading={list.isFetchingNextPage}
            onClick={() => list.fetchNextPage()}
          >
            Show more
          </Button>
        </div>
      ) : null}
    </>
  );
}

export default function Payouts() {
  const qc = useQueryClient();
  const scope = useScope();
  const [tab, setTab] = useState("restaurants");
  const [paying, setPaying] = useState(null);
  const [editing, setEditing] = useState(null);
  const [general, setGeneral] = useState(false);
  const list = useQuery({
    queryKey: ["settlements"],
    queryFn: () => api.get("/v1/admin/settlements"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["settlements"] });

  const payButton = (row, kind) => (
    <Button
      className="max-md:w-full"
      disabled={row.duePaise <= 0}
      onClick={() => setPaying({ ...row, kind })}
    >
      {row.duePaise > 0 ? "Pay" : "All paid"}
    </Button>
  );
  const views = {
    restaurants: {
      rows: [...(list.data?.restaurants ?? [])].sort((a, b) => b.duePaise - a.duePaise),
      empty: "No restaurants yet.",
      icon: "store",
      columns: [
        {
          key: "name",
          header: "Restaurant",
          render: (r) => (
            <Who square name={r.name} src={scope.restaurants.find((x) => x.id === r.id)?.logoUrl} />
          ),
        },
        {
          key: "commissionBps",
          header: "Commission",
          render: (r) => (
            <Button
              variant="ghost"
              className="max-md:!h-8 max-md:!px-0"
              onClick={() => setEditing(r)}
              title="Change the commission"
            >
              {percent(r.commissionBps)} <Icon name="edit" className="h-4 w-4" />
            </Button>
          ),
        },
        amount("salesPaise", "Food sales"),
        amount("commissionPaise", "DEat's share", false, "lg:max-xl:hidden"),
        amount("paidPaise", "Already paid"),
        amount("duePaise", "To pay", true),
        {
          key: "actions",
          header: "",
          phone: "foot",
          className: "text-right",
          render: (r) => payButton(r, "restaurant"),
        },
      ],
    },
    riders: {
      rows: [...(list.data?.riders ?? [])].sort((a, b) => b.duePaise - a.duePaise),
      empty: "No riders yet.",
      icon: "truck",
      columns: [
        {
          key: "name",
          header: "Rider",
          render: (r) => <Who name={r.name ?? "No name yet"} sub={r.phone ?? "No phone"} />,
        },
        amount("cashInHandPaise", "Cash with them"),
        amount("duePaise", "To pay", true),
        {
          key: "actions",
          header: "",
          phone: "foot",
          className: "text-right",
          render: (r) => payButton(r, "rider"),
        },
      ],
    },
    history: {
      rows: list.data?.payouts ?? [],
      empty: "No payments saved yet.",
      icon: "wallet",
      columns: [
        {
          key: "to",
          header: "Paid to",
          render: (p) => (
            <Who
              square={p.kind !== "rider"}
              name={p.to ?? "Closed account"}
              src={
                p.kind === "rider"
                  ? undefined
                  : scope.restaurants.find((x) => x.name === p.to)?.logoUrl
              }
              sub={p.kind === "rider" ? "Rider" : "Restaurant"}
            />
          ),
        },
        { key: "at", header: "When", render: (p) => dateTime(p.at) },
        { key: "method", header: "Paid by", render: (p) => METHODS[p.method] ?? p.method },
        { key: "reference", header: "Reference", render: (p) => p.reference ?? "—" },
        amount("amountPaise", "Amount", true),
      ],
    },
  };
  const view = views[tab];
  const sum = (rows, key) => (rows ?? []).reduce((n, r) => n + Math.max(0, r[key]), 0);

  return (
    <>
      <PageHeader
        title="Payouts"
        subtitle="DEat's commission, and what DEat owes the restaurants and riders for delivered orders"
        actions={
          list.data ? (
            <Button variant="secondary" onClick={() => setGeneral(true)}>
              <Icon name="percent" className="h-4 w-4" /> Commission for all:{" "}
              {percent(list.data.commissionBps)}
              <Icon name="edit" className="h-4 w-4" />
            </Button>
          ) : null
        }
      />
      <Kpis
        items={[
          {
            icon: "percent",
            label: "DEat's commission",
            value: money(sum(list.data?.restaurants, "commissionPaise")),
          },
          {
            icon: "store",
            label: "To pay restaurants",
            value: money(sum(list.data?.restaurants, "duePaise")),
          },
          {
            icon: "scooter",
            label: "To pay riders",
            value: money(sum(list.data?.riders, "duePaise")),
          },
          {
            icon: "wallet",
            label: "Cash with riders",
            value: money(sum(list.data?.riders, "cashInHandPaise")),
          },
        ]}
      />
      <div className="mb-4 flex">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "restaurants", label: "Restaurants" },
            { value: "orders", label: "Each order" },
            { value: "riders", label: "Riders" },
            { value: "history", label: "Payments made" },
          ]}
        />
      </div>
      {view ? (
        <Card>
          <QueryState query={list}>
            <Table
              columns={view.columns}
              rows={view.rows}
              empty={view.empty}
              emptyIcon={view.icon}
            />
          </QueryState>
        </Card>
      ) : (
        <EachOrder restaurants={list.data?.restaurants ?? []} />
      )}
      <p className="mt-3 px-1 text-[13px] text-muted">
        {tab === "orders"
          ? "Commission is a share of the food only, not of the tax or the delivery fee. An order keeps the rate it was delivered with. In-store (POS) sales have none."
          : tab === "restaurants"
            ? "Food sales are after the restaurant's own coupons. Tax and delivery fees are not theirs, and in-store (POS) sales are paid to them directly, so neither is counted."
            : tab === "riders"
              ? "Riders are owed the delivery fees of the orders they delivered. The cash they hold is received on the Riders page."
              : "The latest 50 payments."}
      </p>
      {paying ? <Pay to={paying} onClose={() => setPaying(null)} onDone={refresh} /> : null}
      {general ? (
        <Commission
          generalBps={list.data.commissionBps}
          onClose={() => setGeneral(false)}
          onDone={refresh}
        />
      ) : null}
      {editing ? (
        <Commission restaurant={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
    </>
  );
}
