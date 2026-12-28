"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { HoursEditor } from "../components/HoursEditor.jsx";
import { ImageUpload } from "../components/ImageUpload.jsx";
import { PlacePicker, validPlace } from "../components/Map.jsx";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  Table,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** Add a restaurant, or (with `restaurant`) change its details. Customers see changes right away. */
function RestaurantForm({ restaurant: r, onClose, onDone }) {
  const { restaurants } = useScope();
  const [near] = useState(() => restaurants[0] ?? null);
  const [hours, setHours] = useState(r?.openingHours ?? null);
  const [images, setImages] = useState({}); // new pictures: { logoFileId, coverFileId }
  const [f, setF] = useState({
    ownerEmail: "",
    name: r?.name ?? "",
    slug: r?.slug ?? "",
    description: r?.description ?? "",
    addressLine: r?.addressLine ?? "",
    city: r?.city ?? "",
    latitude: r ? String(r.latitude) : "",
    longitude: r ? String(r.longitude) : "",
    phone: r?.phone ?? "",
    cuisines: r?.cuisines?.join(", ") ?? "",
    minOrder: r ? String(r.minOrderPaise / 100) : "",
    prep: String(r?.avgPrepMinutes ?? 20),
  });
  const place = { lat: f.latitude, lng: f.longitude };
  const set = (k) => (e) =>
    setF((s) => ({
      ...s,
      [k]: e.target.value,
      // the address name follows the restaurant name until someone types their own
      ...(k === "name" && !r && (!s.slug || s.slug === slugify(s.name))
        ? { slug: slugify(e.target.value) }
        : {}),
    }));
  const create = useAction(
    async () => {
      const cuisines = f.cuisines
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      const body = {
        name: f.name.trim(),
        addressLine: f.addressLine.trim(),
        city: f.city.trim(),
        latitude: Number(f.latitude),
        longitude: Number(f.longitude),
        avgPrepMinutes: Number(f.prep) || 20,
        minOrderPaise: Math.round(Number(f.minOrder || 0) * 100),
      };
      if (r)
        return api.patch(`/v1/restaurants/${r.id}`, {
          ...body,
          cuisines,
          phone: f.phone.trim() || null,
          description: f.description.trim() || null,
          openingHours: hours,
          ...images,
        });
      return api.post("/v1/admin/restaurants", {
        ...body,
        ownerEmail: f.ownerEmail.trim(),
        slug: f.slug.trim(),
        ...(cuisines.length ? { cuisines } : {}),
        ...(f.phone.trim() ? { phone: f.phone.trim() } : {}),
        ...(f.description.trim() ? { description: f.description.trim() } : {}),
      });
    },
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );

  const field = (label, key, props = {}) => (
    <Field label={label} hint={props.hint}>
      {(id) => <Input id={id} value={f[key]} onChange={set(key)} {...props} />}
    </Field>
  );
  return (
    <Modal title={r ? `Edit · ${r.name}` : "New restaurant"} onClose={onClose}>
      {r ? null : (
        <>
          <p className="mb-3 text-sm text-muted">
            The owner signs in to the Partner app / this CMS with an email code. The restaurant
            starts as <b>pending</b> until you approve it.
          </p>
          {field("Owner email", "ownerEmail", { type: "email" })}
        </>
      )}
      {field("Restaurant name", "name")}
      {r
        ? null
        : field("URL name (slug)", "slug", { hint: "lowercase letters, numbers and hyphens" })}
      {field("About", "description", { maxLength: 1000 })}
      {field("Address", "addressLine")}
      <div className="grid grid-cols-2 gap-3">
        {field("City", "city")}
        {field("Phone (+91…)", "phone")}
        {field("Cuisines", "cuisines", { hint: "comma separated" })}
        {field("Minimum order (₹)", "minOrder", { inputMode: "decimal" })}
        {field("Prep time (minutes)", "prep", { inputMode: "numeric" })}
      </div>
      <PlacePicker
        {...place}
        near={near}
        onChange={(p) => setF((s) => ({ ...s, latitude: p.lat, longitude: p.lng }))}
      />
      {r ? <HoursEditor value={hours} onChange={setHours} /> : null}
      {r ? (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <ImageUpload
            purpose="restaurant_logo"
            restaurantId={r.id}
            label="Change logo"
            current={r.logoUrl}
            onUploaded={(id) => setImages((s) => ({ ...s, logoFileId: id }))}
          />
          <ImageUpload
            purpose="restaurant_cover"
            restaurantId={r.id}
            label="Change cover photo"
            current={r.coverUrl}
            onUploaded={(id) => setImages((s) => ({ ...s, coverFileId: id }))}
          />
        </div>
      ) : null}
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={create.busy} disabled={!validPlace(place)} onClick={() => create.run()}>
          {r ? "Save" : "Create"}
        </Button>
      </div>
    </Modal>
  );
}

function Staff({ restaurant, onClose }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const staff = useQuery({
    queryKey: ["staff", restaurant.id],
    queryFn: () => api.get(`/v1/restaurants/${restaurant.id}/staff`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["staff", restaurant.id] });
  const add = useAction(
    async () =>
      api.post(`/v1/restaurants/${restaurant.id}/staff`, { email: email.trim().toLowerCase() }),
    {
      onDone: () => {
        setEmail("");
        refresh();
      },
    },
  );
  const remove = useAction(
    async (userId) => api.delete(`/v1/restaurants/${restaurant.id}/staff/${userId}`),
    { onDone: refresh },
  );
  return (
    <Modal title={`Staff · ${restaurant.name}`} onClose={onClose}>
      <QueryState query={staff}>
        <ul className="mb-4 divide-y divide-line text-sm">
          {staff.data?.staff?.map((s) => (
            <li key={s.userId} className="flex items-center justify-between py-2">
              <span className="text-ink">
                {s.fullName ?? s.email ?? s.userId.slice(0, 8)}{" "}
                <Badge tone="brand">{s.staffRole === "vendor_owner" ? "Owner" : "Manager"}</Badge>
                {s.fullName && s.email ? (
                  <span className="block text-xs text-muted">{s.email}</span>
                ) : null}
              </span>
              {s.staffRole !== "vendor_owner" ? (
                <Button variant="danger" loading={remove.busy} onClick={() => remove.run(s.userId)}>
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </QueryState>
      <div className="flex gap-2">
        <Input
          type="email"
          placeholder="Manager's email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button disabled={!email.includes("@")} loading={add.busy} onClick={() => add.run()}>
          Add manager
        </Button>
      </div>
    </Modal>
  );
}

export default function Restaurants() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [staffOf, setStaffOf] = useState(null);
  const [editing, setEditing] = useState(null);
  const list = useQuery({
    queryKey: ["my-restaurants"],
    queryFn: () => api.get("/v1/restaurants/mine"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-restaurants"] });
  const setStatus = useAction(
    async (id, status) => api.put(`/v1/admin/restaurants/${id}/status`, { status }),
    { onDone: refresh },
  );

  const setOpen = useAction(async (id, isOpen) => api.patch(`/v1/restaurants/${id}`, { isOpen }), {
    onDone: refresh,
  });

  const columns = [
    {
      key: "name",
      header: "Restaurant",
      render: (r) => (
        <div>
          <div className="font-semibold">{r.name}</div>
          <div className="text-xs text-muted">
            {r.addressLine}, {r.city}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
    },
    {
      key: "open",
      header: "Accepting orders",
      render: (r) => (
        <div className="flex items-center gap-2">
          {r.isOpen ? <Badge tone="green">Open</Badge> : <Badge>Closed</Badge>}
          {r.status === "active" ? (
            <Button
              variant="ghost"
              loading={setOpen.busy}
              onClick={() => setOpen.run(r.id, !r.isOpen)}
            >
              {r.isOpen ? "Close" : "Open"}
            </Button>
          ) : null}
        </div>
      ),
    },
    { key: "min", header: "Min order", render: (r) => money(r.minOrderPaise) },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (r) => (
        <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" onClick={() => setEditing(r)}>
            Edit
          </Button>
          <Button variant="secondary" onClick={() => setStaffOf(r)}>
            Staff
          </Button>
          {r.status !== "active" ? (
            <Button loading={setStatus.busy} onClick={() => setStatus.run(r.id, "active")}>
              Approve
            </Button>
          ) : null}
          {r.status !== "suspended" ? (
            <Button
              variant="danger"
              loading={setStatus.busy}
              onClick={() => setStatus.run(r.id, "suspended")}
            >
              Suspend
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Restaurants"
        subtitle="Onboard, approve and suspend"
        actions={<Button onClick={() => setCreating(true)}>New restaurant</Button>}
      />
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={list.data?.restaurants ?? []}
            empty="No restaurants yet. Add your first one to start taking orders."
            emptyIcon="store"
            emptyAction={<Button onClick={() => setCreating(true)}>New restaurant</Button>}
          />
        </QueryState>
      </Card>
      {creating ? <RestaurantForm onClose={() => setCreating(false)} onDone={refresh} /> : null}
      {editing ? (
        <RestaurantForm restaurant={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
      {staffOf ? <Staff restaurant={staffOf} onClose={() => setStaffOf(null)} /> : null}
    </>
  );
}
