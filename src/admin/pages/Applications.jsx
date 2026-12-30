"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PlacePicker, validPlace } from "../components/Map.jsx";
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
  Table,
  Tabs,
  Who,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, dateTime } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

/** The reviewer checks the details, adds where the restaurant is on the map, and approves or rejects. */
function Review({ application: a, onClose, onDone }) {
  const { restaurants } = useScope();
  const [place, setPlace] = useState({ lat: "", lng: "" });
  // Start the map in the same town when we already know a restaurant there.
  const [near] = useState(
    () =>
      restaurants.find((r) => r.city?.toLowerCase() === a.city?.toLowerCase()) ??
      restaurants[0] ??
      null,
  );
  const [note, setNote] = useState("");
  const approve = useAction(
    async () =>
      api.post(`/v1/admin/restaurant-applications/${a.id}/approve`, {
        latitude: Number(place.lat),
        longitude: Number(place.lng),
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  const reject = useAction(
    async () => api.post(`/v1/admin/restaurant-applications/${a.id}/reject`, { note: note.trim() }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  const validCoords = validPlace(place);

  const row = (label, value) => (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="min-w-0 break-words text-right font-bold">{value || "—"}</span>
    </div>
  );

  return (
    <Modal title={a.name} onClose={onClose}>
      <div className="mb-4 divide-y divide-line rounded-[20px] border border-line px-4 py-1">
        {row("Applicant", a.applicantEmail)}
        {a.emailChecked === false ? row("Email checked", "No, call them first") : null}
        {row("Cuisines", a.cuisines?.join(", "))}
        {row("Address", `${a.addressLine}, ${a.city}${a.pincode ? ` - ${a.pincode}` : ""}`)}
        {row("Phone", a.phone)}
        {row("FSSAI number", a.fssaiNumber)}
        {row("GST number", a.gstNumber)}
        {row("Applied", dateTime(a.createdAt))}
      </div>
      <Notice tone="amber">
        Check the FSSAI number on the official FSSAI site before approving. Approving makes the
        applicant the owner; the restaurant stays &quot;pending&quot; until you activate it in
        Restaurants.
      </Notice>
      <PlacePicker {...place} near={near} onChange={setPlace} />
      <Field label="Reason (needed to reject)">
        {(id) => (
          <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        )}
      </Field>
      <div className="form-actions">
        <Button
          variant="danger"
          loading={reject.busy}
          disabled={note.trim().length < 2 || approve.busy}
          onClick={() => reject.run()}
        >
          Reject
        </Button>
        <Button
          loading={approve.busy}
          disabled={!validCoords || reject.busy}
          onClick={() => approve.run()}
        >
          Approve
        </Button>
      </div>
    </Modal>
  );
}

export default function Applications() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [open, setOpen] = useState(null);
  const list = useQuery({
    queryKey: ["applications", status],
    queryFn: () => api.get("/v1/admin/restaurant-applications", { status }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["applications"] });

  const columns = [
    {
      key: "name",
      header: "Restaurant",
      render: (a) => <Who square name={a.name} sub={a.cuisines?.join(", ")} />,
    },
    { key: "who", header: "Applicant", render: (a) => a.applicantEmail ?? "—" },
    { key: "city", header: "City", render: (a) => a.city },
    { key: "at", header: "Applied", render: (a) => ago(a.createdAt) },
    {
      key: "status",
      header: "",
      phone: "foot",
      className: "text-right",
      render: (a) =>
        a.status === "pending" ? (
          // the window opens with a click anywhere on the row
          <Button className="max-md:w-full">Check</Button>
        ) : (
          <span className="capitalize">
            <Badge tone={statusTone(a.status)}>{a.status}</Badge>
          </span>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Applications" subtitle="Restaurants that want to sell on DEat" />
      <div className="mb-4 flex md:mb-5">
        <Tabs
          value={status}
          onChange={setStatus}
          options={[
            { value: "pending", label: "To check" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
          ]}
        />
      </div>
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={list.data?.applications ?? []}
            onRowClick={status === "pending" ? setOpen : undefined}
            empty={
              status === "pending"
                ? "No restaurant is waiting for an answer."
                : "No applications here."
            }
            emptyIcon="store"
          />
        </QueryState>
      </Card>
      {open ? <Review application={open} onClose={() => setOpen(null)} onDone={refresh} /> : null}
    </>
  );
}
