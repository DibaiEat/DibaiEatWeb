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
  PageHeader,
  QueryState,
  Select,
  Table,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime, money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const VEHICLES = ["bike", "scooter", "bicycle", "car"];

/** The rider brings the cash of their cash-on-delivery orders to the office. */
function ReceiveCash({ driver, onClose, onDone }) {
  const [rupees, setRupees] = useState(String(driver.cashInHandPaise / 100));
  const [note, setNote] = useState("");
  const paise = Math.round(Number(rupees) * 100);
  const ok = paise > 0 && paise <= driver.cashInHandPaise;
  const save = useAction(
    async () =>
      api.post(`/v1/admin/drivers/${driver.userId}/cash`, {
        amountPaise: paise,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title={`Cash from ${driver.name ?? "rider"}`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        They are holding <b className="text-ink">{money(driver.cashInHandPaise)}</b> from cash
        orders. Enter what you have counted; the rider sees it in their app.
      </p>
      <Field label="Amount received (₹)">
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            value={rupees}
            onChange={(e) => setRupees(e.target.value)}
          />
        )}
      </Field>
      <Field label="Note (optional)">
        {(id) => (
          <Input id={id} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!ok} loading={save.busy} onClick={() => save.run()}>
          Cash received
        </Button>
      </div>
    </Modal>
  );
}

function EditVehicle({ driver, onClose, onDone }) {
  const [type, setType] = useState(driver.vehicleType);
  const [number, setNumber] = useState(driver.vehicleNumber ?? "");
  const save = useAction(
    async () =>
      api.patch(`/v1/admin/drivers/${driver.userId}`, {
        vehicleType: type,
        vehicleNumber: number.trim() || null,
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title={`Vehicle · ${driver.name ?? "rider"}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vehicle">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              {VEHICLES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Vehicle number">
          {(id) => (
            <Input
              id={id}
              value={number}
              maxLength={20}
              onChange={(e) => setNumber(e.target.value)}
            />
          )}
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={save.busy} onClick={() => save.run()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

function NewDriver({ onClose, onDone }) {
  const [f, setF] = useState({ email: "", fullName: "", vehicleType: "bike", vehicleNumber: "" });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const create = useAction(
    async () =>
      api.post("/v1/admin/drivers", {
        email: f.email.trim(),
        vehicleType: f.vehicleType,
        ...(f.fullName.trim() ? { fullName: f.fullName.trim() } : {}),
        ...(f.vehicleNumber.trim() ? { vehicleNumber: f.vehicleNumber.trim() } : {}),
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title="New delivery partner" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        They sign in to the Delivery app with an email code. The account is approved immediately.
      </p>
      <Field label="Email">
        {(id) => <Input id={id} type="email" value={f.email} onChange={set("email")} />}
      </Field>
      <Field label="Full name">
        {(id) => <Input id={id} value={f.fullName} onChange={set("fullName")} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vehicle">
          {(id) => (
            <Select id={id} value={f.vehicleType} onChange={set("vehicleType")}>
              {VEHICLES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Vehicle number">
          {(id) => <Input id={id} value={f.vehicleNumber} onChange={set("vehicleNumber")} />}
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={create.busy} onClick={() => create.run()}>
          Create
        </Button>
      </div>
    </Modal>
  );
}

export default function Drivers() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [cashFrom, setCashFrom] = useState(null);
  const [vehicleOf, setVehicleOf] = useState(null);
  const list = useQuery({
    queryKey: ["drivers"],
    queryFn: () => api.get("/v1/admin/drivers"),
    refetchInterval: 15_000,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["drivers"] });
  const setStatus = useAction(
    async (id, status) => api.put(`/v1/admin/drivers/${id}/status`, { status }),
    { onDone: refresh },
  );

  const drivers = list.data?.drivers;
  const online = useMemo(
    () =>
      (drivers ?? [])
        .filter((d) => d.location)
        .map((d) => ({
          id: d.userId,
          kind: d.activeOrder ? "busy" : "rider",
          label: d.name ?? d.vehicleNumber ?? "Rider",
          ...d.location,
        })),
    [drivers],
  );
  const cash = (drivers ?? []).reduce((n, d) => n + d.cashInHandPaise, 0);

  const columns = [
    {
      key: "name",
      header: "Driver",
      render: (d) => (
        <div>
          <div className="font-semibold">{d.name ?? d.userId.slice(0, 8)}</div>
          <div className="text-xs text-muted">
            {[d.phone, d.vehicleType, d.vehicleNumber].filter(Boolean).join(" · ")}
          </div>
          {d.rating !== null ? (
            <div className="text-xs text-muted">
              ★ {d.rating.toFixed(1)} ({d.ratingCount})
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Account",
      render: (d) => <Badge tone={statusTone(d.status)}>{d.status}</Badge>,
    },
    {
      key: "online",
      header: "Now",
      render: (d) =>
        d.activeOrder ? (
          <Badge tone="brand">On order #{d.activeOrder.orderNumber}</Badge>
        ) : d.isOnline ? (
          <Badge tone="green">Online</Badge>
        ) : (
          <Badge>Offline</Badge>
        ),
    },
    {
      key: "seen",
      header: "Last location",
      render: (d) => (
        <span className="text-muted">{d.lastSeenAt ? dateTime(d.lastSeenAt) : "-"}</span>
      ),
    },
    {
      key: "cash",
      header: "Cash in hand",
      className: "text-right",
      render: (d) => <span className="font-semibold">{money(d.cashInHandPaise)}</span>,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (d) => (
        <div className="flex justify-end gap-2">
          {d.cashInHandPaise > 0 ? (
            <Button onClick={() => setCashFrom(d)}>Receive cash</Button>
          ) : null}
          <Button variant="secondary" onClick={() => setVehicleOf(d)}>
            Vehicle
          </Button>
          {d.status === "suspended" ? (
            <Button loading={setStatus.busy} onClick={() => setStatus.run(d.userId, "approved")}>
              Approve
            </Button>
          ) : (
            <Button
              variant="danger"
              loading={setStatus.busy}
              onClick={() => setStatus.run(d.userId, "suspended")}
            >
              Suspend
            </Button>
          )}
        </div>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Delivery partners"
        subtitle="Onboard and manage drivers"
        actions={<Button onClick={() => setCreating(true)}>New driver</Button>}
      />
      {online.length > 0 ? (
        <Card title={`Riders online now (${online.length})`} className="mb-5">
          <MapView markers={online} height={320} />
          <p className="mt-2 text-xs text-faint">
            Green: free. Blue: on an order. Positions refresh every 15 seconds.
          </p>
        </Card>
      ) : null}
      {cash > 0 ? (
        <p className="mb-3 text-sm text-muted">
          Cash with riders right now: <b className="text-ink">{money(cash)}</b>
        </p>
      ) : null}
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={drivers ?? []}
            empty="No delivery partners yet. Add a driver so ready orders can be offered to them."
            emptyIcon="truck"
            emptyAction={<Button onClick={() => setCreating(true)}>New driver</Button>}
          />
        </QueryState>
      </Card>
      {cashFrom ? (
        <ReceiveCash driver={cashFrom} onClose={() => setCashFrom(null)} onDone={refresh} />
      ) : null}
      {vehicleOf ? (
        <EditVehicle driver={vehicleOf} onClose={() => setVehicleOf(null)} onDone={refresh} />
      ) : null}
      {creating ? <NewDriver onClose={() => setCreating(false)} onDone={refresh} /> : null}
    </>
  );
}
