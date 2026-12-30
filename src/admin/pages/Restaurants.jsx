"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { HoursEditor } from "../components/HoursEditor.jsx";
import { Icon } from "../components/icons.jsx";
import { ImageUpload } from "../components/ImageUpload.jsx";
import { PasswordModal } from "../components/PasswordModal.jsx";
import { PlacePicker, validPlace } from "../components/Map.jsx";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  SearchBox,
  Switch,
  Tabs,
  Who,
  statusTone,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { money } from "../lib/format.js";
import { useAuth } from "../state/auth.jsx";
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
            The owner signs in with this email. Make their password under <b>Staff</b> afterwards.
            The restaurant starts as <b>pending</b> until you approve it.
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
      <div className="form-actions">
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
  const { isSuperAdmin } = useAuth();
  const [email, setEmail] = useState("");
  const [passwordOf, setPasswordOf] = useState(null);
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
  if (passwordOf)
    return (
      <PasswordModal
        userId={passwordOf.userId}
        name={passwordOf.fullName ?? passwordOf.email ?? "staff"}
        where="dibaieat.com/vendor"
        onClose={() => setPasswordOf(null)}
      />
    );
  return (
    <Modal title={`Staff · ${restaurant.name}`} onClose={onClose}>
      <QueryState query={staff}>
        <ul className="mb-4 divide-y divide-line text-sm">
          {staff.data?.staff?.map((s) => (
            <li key={s.userId} className="flex items-center justify-between gap-3 py-3">
              <Who
                name={s.fullName ?? s.email ?? s.userId.slice(0, 8)}
                sub={[s.staffRole === "vendor_owner" ? "Owner" : "Manager", s.fullName && s.email]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <span className="flex shrink-0 flex-wrap justify-end gap-2">
                {isSuperAdmin ? (
                  <Button variant="secondary" onClick={() => setPasswordOf(s)}>
                    Password
                  </Button>
                ) : null}
                {s.staffRole !== "vendor_owner" ? (
                  <Button
                    variant="danger"
                    loading={remove.busy}
                    onClick={() => remove.run(s.userId)}
                  >
                    Remove
                  </Button>
                ) : null}
              </span>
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

function RestaurantCard({ restaurant: r, busy, onEdit, onStaff, onOpen, onStatus }) {
  const [broken, setBroken] = useState(false);
  const active = r.status === "active";
  return (
    <li className="flex flex-col overflow-hidden rounded-[24px] border border-line bg-card shadow-soft dark:shadow-none">
      <div className="relative h-28 bg-[linear-gradient(110deg,#FFD766,#FF9A2E_55%,#D8201C)] md:h-32">
        {r.coverUrl && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- already the right size
          <img
            src={r.coverUrl}
            alt=""
            loading="lazy"
            onError={() => setBroken(true)}
            className={`h-full w-full object-cover ${active ? "" : "grayscale"}`}
          />
        ) : null}
        <span className="absolute right-3 top-3 rounded-full bg-card capitalize">
          <Badge tone={statusTone(r.status)}>{r.status}</Badge>
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4 pt-0">
        <Avatar
          name={r.name}
          src={r.logoUrl}
          square
          className="relative -mt-8 h-16 w-16 border-4 border-card text-lg"
        />
        <h2 className="mt-2 break-words text-[18px] font-extrabold leading-snug text-ink">
          {r.name}
        </h2>
        <p className="flex gap-1.5 break-words text-[13px] leading-snug text-muted">
          <Icon name="pin" className="mt-px h-4 w-4 shrink-0" />
          {/* many addresses already name the town */}
          {[
            r.addressLine,
            r.addressLine?.toLowerCase().includes(r.city?.toLowerCase()) ? "" : r.city,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="mt-1 text-[13px] text-muted">
          Minimum order <b className="text-ink">{money(r.minOrderPaise)}</b>
          {r.phone ? null : (
            <span className="text-red-600 dark:text-red-400"> · No phone number</span>
          )}
        </p>
        <div className="mt-auto pt-3">
          {active ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-bg px-3.5 py-2.5">
              <span className="text-sm font-bold text-ink">
                {r.isOpen ? "Taking orders" : "Closed now"}
              </span>
              <Switch
                checked={r.isOpen}
                disabled={busy}
                onChange={onOpen}
                label={`${r.name} takes orders`}
              />
            </div>
          ) : (
            <Button className="w-full" disabled={busy} onClick={() => onStatus("active")}>
              {r.status === "pending" ? "Approve" : "Make active again"}
            </Button>
          )}
          <div className="mt-2.5 flex gap-2">
            <Button variant="secondary" className="flex-1 !px-2" onClick={onEdit}>
              <Icon name="edit" className="h-4 w-4" /> Edit
            </Button>
            <Button variant="secondary" className="flex-1 !px-2" onClick={onStaff}>
              <Icon name="users" className="h-4 w-4" /> Staff
            </Button>
            {r.status === "suspended" ? null : (
              <Button
                variant="danger"
                className="flex-1 !px-2"
                disabled={busy}
                onClick={() =>
                  window.confirm(`Suspend ${r.name}? Customers will no longer see it.`) &&
                  onStatus("suspended")
                }
              >
                Suspend
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function Restaurants() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [staffOf, setStaffOf] = useState(null);
  const [editing, setEditing] = useState(null);
  const [status, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const list = useQuery({
    queryKey: ["my-restaurants"],
    queryFn: () => api.get("/v1/restaurants/mine"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-restaurants"] });
  const setStatus = useAction(
    async (id, to) => api.put(`/v1/admin/restaurants/${id}/status`, { status: to }),
    { onDone: refresh },
  );

  const setOpen = useAction(async (id, isOpen) => api.patch(`/v1/restaurants/${id}`, { isOpen }), {
    onDone: refresh,
  });

  const all = list.data?.restaurants ?? [];
  const needle = q.trim().toLowerCase();
  const shown = all.filter(
    (r) => (!status || r.status === status) && r.name.toLowerCase().includes(needle),
  );
  const count = (of) => all.filter((r) => r.status === of).length;

  return (
    <>
      <PageHeader
        title="Restaurants"
        subtitle={`${all.length} on DEat · ${all.filter((r) => r.status === "active" && r.isOpen).length} open now`}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" className="h-4 w-4" /> New restaurant
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3 md:mb-5">
        <Tabs
          value={status}
          onChange={setStatusFilter}
          options={[
            { value: "", label: "All" },
            { value: "active", label: "Active" },
            { value: "pending", label: "To approve", count: count("pending") },
            { value: "suspended", label: "Suspended" },
          ]}
        />
        <SearchBox
          aria-label="Search restaurants"
          placeholder="Search a restaurant…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <QueryState query={list}>
        {shown.length === 0 ? (
          <Card>
            <Empty
              icon="store"
              action={
                all.length === 0 ? (
                  <Button onClick={() => setCreating(true)}>New restaurant</Button>
                ) : null
              }
            >
              {all.length === 0
                ? "No restaurants yet. Add your first one to start taking orders."
                : "No restaurant matches."}
            </Empty>
          </Card>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3 md:gap-5">
            {shown.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                busy={setOpen.busy || setStatus.busy}
                onEdit={() => setEditing(r)}
                onStaff={() => setStaffOf(r)}
                onOpen={(isOpen) => setOpen.run(r.id, isOpen)}
                onStatus={(to) => setStatus.run(r.id, to)}
              />
            ))}
          </ul>
        )}
      </QueryState>
      {creating ? <RestaurantForm onClose={() => setCreating(false)} onDone={refresh} /> : null}
      {editing ? (
        <RestaurantForm restaurant={editing} onClose={() => setEditing(null)} onDone={refresh} />
      ) : null}
      {staffOf ? <Staff restaurant={staffOf} onClose={() => setStaffOf(null)} /> : null}
    </>
  );
}
