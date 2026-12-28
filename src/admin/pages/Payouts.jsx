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
  Select,
  Table,
  Tabs,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime, money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const METHODS = { bank: "Bank transfer", upi: "UPI", cash: "Cash" };
const percent = (bps) => `${bps / 100}%`;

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
      <div className="flex justify-end gap-2">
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

function Commission({ restaurant, onClose, onDone }) {
  const [value, setValue] = useState(String(restaurant.commissionBps / 100));
  const bps = Math.round(Number(value) * 100);
  const ok = value.trim() !== "" && bps >= 0 && bps <= 5000;
  const save = useAction(
    async () =>
      api.put(`/v1/admin/settlements/restaurants/${restaurant.id}/commission`, {
        commissionBps: bps,
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title={`Commission · ${restaurant.name}`} onClose={onClose}>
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
      <div className="flex justify-end gap-2">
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

const amount = (key, header, bold) => ({
  key,
  header,
  className: "text-right",
  render: (row) => <span className={bold ? "font-semibold" : ""}>{money(row[key])}</span>,
});

export default function Payouts() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("restaurants");
  const [paying, setPaying] = useState(null);
  const [editing, setEditing] = useState(null);
  const list = useQuery({
    queryKey: ["settlements"],
    queryFn: () => api.get("/v1/admin/settlements"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["settlements"] });

  const payButton = (row, kind) => (
    <Button disabled={row.duePaise <= 0} onClick={() => setPaying({ ...row, kind })}>
      Pay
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
          render: (r) => <span className="font-semibold">{r.name}</span>,
        },
        {
          key: "commissionBps",
          header: "Commission",
          render: (r) => (
            <Button variant="ghost" onClick={() => setEditing(r)} title="Change the commission">
              {percent(r.commissionBps)} · Change
            </Button>
          ),
        },
        amount("salesPaise", "Food sales"),
        amount("commissionPaise", "DEat's share"),
        amount("paidPaise", "Already paid"),
        amount("duePaise", "To pay", true),
        {
          key: "actions",
          header: "",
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
          render: (r) => (
            <div>
              <div className="font-semibold">{r.name ?? "No name yet"}</div>
              <div className="text-xs text-muted">{r.phone ?? "No phone"}</div>
            </div>
          ),
        },
        amount("cashInHandPaise", "Cash with them"),
        amount("duePaise", "To pay", true),
        {
          key: "actions",
          header: "",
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
            <span>
              <b className="font-semibold">{p.to ?? "Closed account"}</b>{" "}
              <Badge>{p.kind === "rider" ? "Rider" : "Restaurant"}</Badge>
            </span>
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

  return (
    <>
      <PageHeader
        title="Payouts"
        subtitle="What DEat owes the restaurants and riders for delivered orders"
        actions={
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { value: "restaurants", label: "Restaurants" },
              { value: "riders", label: "Riders" },
              { value: "history", label: "History" },
            ]}
          />
        }
      />
      <Card>
        <QueryState query={list}>
          <Table columns={view.columns} rows={view.rows} empty={view.empty} emptyIcon={view.icon} />
        </QueryState>
      </Card>
      <p className="mt-3 text-xs text-muted">
        {tab === "restaurants"
          ? "Food sales are after the restaurant's own coupons. Tax and delivery fees are not theirs, and in-store (POS) sales are paid to them directly, so neither is counted."
          : tab === "riders"
            ? "Riders are owed the delivery fees of the orders they delivered. The cash they hold is received on the Drivers page."
            : "The latest 50 payments."}
      </p>
      {paying ? <Pay to={paying} onClose={() => setPaying(null)} onDone={refresh} /> : null}
      {editing ? (
        <Commission restaurant={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
    </>
  );
}
