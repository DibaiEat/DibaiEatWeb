"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Icon } from "../components/icons.jsx";
import { PasswordModal } from "../components/PasswordModal.jsx";
import { MapView } from "../components/Map.jsx";
import {
  Badge,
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
  Who,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, money } from "../lib/format.js";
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
      <div className="form-actions">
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
      <div className="form-actions">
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

function NewDriver({ onClose, onDone, onCreated }) {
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
      onDone: (made) => {
        onDone();
        onClose();
        onCreated({ userId: made.userId, name: f.fullName.trim() || f.email.trim() });
      },
    },
  );
  return (
    <Modal title="New rider" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        They sign in with their email. You make their password in the next step. The account is
        approved immediately.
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
      <div className="form-actions">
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
  const [passwordOf, setPasswordOf] = useState(null);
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
      header: "Rider",
      render: (d) => (
        <Who
          name={d.name ?? d.userId.slice(0, 8)}
          sub={[d.phone, d.vehicleType, d.vehicleNumber].filter(Boolean).join(" · ")}
        />
      ),
    },
    {
      key: "online",
      header: "Now",
      phone: "tag",
      render: (d) =>
        d.status !== "approved" ? (
          <span className="capitalize">
            <Badge tone={statusTone(d.status)}>{d.status}</Badge>
          </span>
        ) : d.activeOrder ? (
          <span className="whitespace-nowrap">
            <Badge tone="brand">On #{d.activeOrder.orderNumber}</Badge>
          </span>
        ) : d.isOnline ? (
          <Badge tone="green">Online, free</Badge>
        ) : (
          <Badge>Offline</Badge>
        ),
    },
    {
      key: "rating",
      header: "Rating",
      phone: "tag",
      render: (d) =>
        d.rating === null ? (
          <span className="text-faint max-md:hidden">—</span>
        ) : (
          <span className="flex items-center gap-1 font-bold">
            <span className="text-amber-500">★</span> {d.rating.toFixed(1)}
            <span className="font-normal text-muted">({d.ratingCount})</span>
          </span>
        ),
    },
    {
      key: "seen",
      header: "Last seen",
      phone: "tag",
      className: "lg:max-xl:hidden",
      render: (d) => (
        <span className="text-muted">{d.lastSeenAt ? ago(d.lastSeenAt) : "Not seen yet"}</span>
      ),
    },
    {
      key: "cash",
      header: "Cash with them",
      phone: "side",
      className: "text-right",
      render: (d) => (
        <span className={`text-[16px] font-extrabold ${d.cashInHandPaise > 0 ? "" : "text-faint"}`}>
          {money(d.cashInHandPaise)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      phone: "foot",
      className: "text-right",
      render: (d) => (
        <div className="flex flex-wrap gap-2 md:min-w-[210px] md:justify-end 2xl:flex-nowrap">
          {d.cashInHandPaise > 0 ? (
            <Button onClick={() => setCashFrom(d)}>Receive cash</Button>
          ) : null}
          <Button variant="secondary" onClick={() => setVehicleOf(d)}>
            Vehicle
          </Button>
          <Button variant="secondary" onClick={() => setPasswordOf(d)}>
            Password
          </Button>
          {d.status === "suspended" ? (
            <Button loading={setStatus.busy} onClick={() => setStatus.run(d.userId, "approved")}>
              Approve
            </Button>
          ) : (
            <Button
              variant="danger"
              loading={setStatus.busy}
              onClick={() =>
                window.confirm(`Suspend ${d.name ?? "this rider"}? They get no more deliveries.`) &&
                setStatus.run(d.userId, "suspended")
              }
            >
              Suspend
            </Button>
          )}
        </div>
      ),
    },
  ];
  const isOut = (d) => d.status === "approved" && d.isOnline;
  return (
    <>
      <PageHeader
        title="Riders"
        subtitle="Who is on the road, and the cash they hold"
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" className="h-4 w-4" /> New rider
          </Button>
        }
      />
      <Kpis
        items={[
          {
            icon: "check",
            label: "Online and free",
            value: (drivers ?? []).filter((d) => isOut(d) && !d.activeOrder).length,
          },
          {
            icon: "scooter",
            label: "On a delivery",
            value: (drivers ?? []).filter((d) => d.activeOrder).length,
          },
          { icon: "users", label: "All riders", value: (drivers ?? []).length },
          { icon: "wallet", label: "Cash with riders", value: money(cash) },
        ]}
      />
      {online.length > 0 ? (
        <Card title="On the map now" className="mb-3 md:mb-6">
          <MapView markers={online} height={300} />
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#15803D]" /> Free
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#1D4ED8]" /> On a delivery
            </span>
            <span>Refreshes every 15 seconds</span>
          </p>
        </Card>
      ) : null}
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={drivers ?? []}
            empty="No riders yet. Add one, so that ready orders can be offered to them."
            emptyIcon="scooter"
            emptyAction={<Button onClick={() => setCreating(true)}>New rider</Button>}
          />
        </QueryState>
      </Card>
      {cashFrom ? (
        <ReceiveCash driver={cashFrom} onClose={() => setCashFrom(null)} onDone={refresh} />
      ) : null}
      {vehicleOf ? (
        <EditVehicle driver={vehicleOf} onClose={() => setVehicleOf(null)} onDone={refresh} />
      ) : null}
      {passwordOf ? (
        <PasswordModal
          userId={passwordOf.userId}
          name={passwordOf.name ?? "rider"}
          where="dibaieat.com/driver"
          onClose={() => setPasswordOf(null)}
        />
      ) : null}
      {creating ? (
        <NewDriver onClose={() => setCreating(false)} onDone={refresh} onCreated={setPasswordOf} />
      ) : null}
    </>
  );
}
