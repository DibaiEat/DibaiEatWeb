"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ImageUpload } from "../components/ImageUpload.jsx";
import { Icon } from "../components/icons.jsx";
import {
  Avatar,
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  RunBadge,
  Select,
  Switch,
  Tabs,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime, runState, toLocalInput } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** Add a category, or (with `category`) change its name, order or picture. */
function CategoryForm({ category: c, roots, onClose, onDone }) {
  const [f, setF] = useState({
    name: c?.name ?? "",
    slug: c?.slug ?? "",
    parentId: "",
    sortOrder: String(c?.sortOrder ?? 0),
    fileId: "",
  });
  const create = useAction(
    async () => {
      if (c)
        return api.patch(`/v1/admin/categories/${c.id}`, {
          name: f.name.trim(),
          sortOrder: Number(f.sortOrder) || 0,
          ...(f.fileId ? { imageFileId: f.fileId } : {}),
        });
      return api.post("/v1/admin/categories", {
        name: f.name.trim(),
        slug: f.slug.trim(),
        sortOrder: Number(f.sortOrder) || 0,
        ...(f.parentId ? { parentId: f.parentId } : {}),
        ...(f.fileId ? { imageFileId: f.fileId } : {}),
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
    <Modal title={c ? `Edit · ${c.name}` : "New category"} onClose={onClose}>
      <Field label="Name">
        {(id) => (
          <Input
            id={id}
            value={f.name}
            onChange={(e) =>
              setF({ ...f, name: e.target.value, slug: f.slug || slugify(e.target.value) })
            }
          />
        )}
      </Field>
      {c ? null : (
        <>
          <Field
            label="URL name (slug)"
            hint="small letters, digits and dashes; cannot be changed later"
          >
            {(id) => (
              <Input
                id={id}
                value={f.slug}
                onChange={(e) => setF({ ...f, slug: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="Parent"
            hint="leave empty for a main category; pick one to make a sub-category"
          >
            {(id) => (
              <Select
                id={id}
                value={f.parentId}
                onChange={(e) => setF({ ...f, parentId: e.target.value })}
              >
                <option value="">(main category)</option>
                {roots.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      )}
      <Field label="Order" hint="lower numbers come first">
        {(id) => (
          <Input
            id={id}
            inputMode="numeric"
            value={f.sortOrder}
            onChange={(e) => setF({ ...f, sortOrder: e.target.value })}
          />
        )}
      </Field>
      <ImageUpload
        purpose="category"
        label={c ? "Picture (choose a new one to change it)" : "Image (optional)"}
        current={c?.imageUrl}
        onUploaded={(fileId) => setF((x) => ({ ...x, fileId }))}
      />
      <div className="form-actions">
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

const Bar = ({ text, children }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <p className="min-w-0 text-sm text-muted">{text}</p>
    {children}
  </div>
);

function Categories() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const list = useQuery({ queryKey: ["categories"], queryFn: () => api.get("/v1/categories") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["categories"] });
  const toggle = useAction(
    async (c) => api.patch(`/v1/admin/categories/${c.id}`, { isActive: !c.isActive }),
    { onDone: refresh },
  );
  const roots = list.data?.categories ?? [];
  const row = (c, sub) => (
    <div className={`flex items-center gap-3 ${c.isActive ? "" : "opacity-60"}`}>
      <Avatar
        square
        name={c.name}
        src={c.imageUrl}
        className={sub ? "h-10 w-10" : "h-12 w-12 text-lg min-[360px]:h-16 min-[360px]:w-16"}
      />
      <div className="min-w-0 flex-1">
        <p
          className={`break-words leading-snug text-ink ${sub ? "text-sm font-bold" : "text-[17px] font-extrabold"}`}
        >
          {c.name}
        </p>
        <p className="break-words text-xs text-faint">{c.isActive ? c.slug : "Hidden"}</p>
      </div>
      <button
        type="button"
        aria-label={`Edit ${c.name}`}
        onClick={() => setEditing(c)}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-brand-600 hover:bg-bg"
      >
        <Icon name="edit" className="h-[18px] w-[18px]" />
      </button>
      <Switch
        label={`${c.name} shown to customers`}
        checked={c.isActive}
        disabled={toggle.busy}
        onChange={() => toggle.run(c)}
      />
    </div>
  );
  return (
    <>
      <Bar text="What customers tap on the home page. The switch shows or hides one.">
        <Button onClick={() => setCreating(true)}>
          <Icon name="plus" className="h-4 w-4" /> New category
        </Button>
      </Bar>
      <QueryState query={list}>
        {roots.length === 0 ? (
          <Card>
            <Empty icon="layers">
              No categories yet. Add a few (Pizza, Burgers, Desserts) so customers can browse.
            </Empty>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {roots.map((r) => (
              <li
                key={r.id}
                className="rounded-[24px] border border-line bg-card p-4 shadow-soft dark:shadow-none"
              >
                {row(r)}
                {r.children?.length ? (
                  <ul className="mt-3 space-y-2.5 border-t border-line pt-3">
                    {r.children.map((c) => (
                      <li key={c.id}>{row(c, true)}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {creating ? (
        <CategoryForm roots={roots} onClose={() => setCreating(false)} onDone={refresh} />
      ) : null}
      {editing ? (
        <CategoryForm
          category={editing}
          roots={roots}
          onClose={() => setEditing(null)}
          onDone={refresh}
        />
      ) : null}
    </>
  );
}

/** Add a banner, or (with `banner`) change it. */
function BannerForm({ banner: b, restaurants, onClose, onDone }) {
  const [f, setF] = useState({
    title: b?.title ?? "",
    fileId: "",
    linkType: b?.linkType ?? "none",
    linkId: b?.linkId ?? "",
    startsAt: toLocalInput(b?.startsAt),
    endsAt: toLocalInput(b?.endsAt),
    badge: b?.badge ?? "",
    headline: b?.headline ?? "",
    subtitle: b?.subtitle ?? "",
    ctaLabel: b?.ctaLabel ?? "",
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get("/v1/categories"),
  });
  const create = useAction(
    async () => {
      const words = (k) => f[k].trim() || null;
      const when = (k) => (f[k] ? new Date(f[k]).toISOString() : null);
      if (b)
        return api.patch(`/v1/admin/banners/${b.id}`, {
          title: f.title.trim(),
          linkType: f.linkType,
          linkId: f.linkType === "none" ? null : f.linkId || null,
          startsAt: when("startsAt"),
          endsAt: when("endsAt"),
          badge: words("badge"),
          headline: words("headline"),
          subtitle: words("subtitle"),
          ctaLabel: words("ctaLabel"),
          ...(f.fileId ? { imageFileId: f.fileId } : {}),
        });
      return api.post("/v1/admin/banners", {
        title: f.title.trim(),
        imageFileId: f.fileId,
        linkType: f.linkType,
        ...(f.linkType !== "none" && f.linkId ? { linkId: f.linkId } : {}),
        ...(f.startsAt ? { startsAt: new Date(f.startsAt).toISOString() } : {}),
        ...(f.endsAt ? { endsAt: new Date(f.endsAt).toISOString() } : {}),
        ...(f.badge.trim() ? { badge: f.badge.trim() } : {}),
        ...(f.headline.trim() ? { headline: f.headline.trim() } : {}),
        ...(f.subtitle.trim() ? { subtitle: f.subtitle.trim() } : {}),
        ...(f.ctaLabel.trim() ? { ctaLabel: f.ctaLabel.trim() } : {}),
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
    <Modal title={b ? `Edit · ${b.title}` : "New banner"} onClose={onClose}>
      <Field label="Title">
        {(id) => (
          <Input
            id={id}
            value={f.title}
            maxLength={80}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
        )}
      </Field>
      <ImageUpload
        purpose="banner"
        wide
        current={b?.imageUrl}
        label={
          f.headline.trim()
            ? "Dish picture (PNG/WebP with a clear background works best)"
            : "Banner image (wide, JPG/PNG/WebP)"
        }
        onUploaded={(fileId) => setF((x) => ({ ...x, fileId }))}
      />
      <p className="mb-4 text-xs text-faint">
        Optional: add a headline to show this as an offer card in the app (red card with your words
        and the picture on the right). Leave the headline empty for a plain picture banner.
      </p>
      <Field label="Headline (e.g. Flat 50% OFF)">
        {(id) => (
          <Input
            id={id}
            value={f.headline}
            maxLength={40}
            onChange={(e) => setF({ ...f, headline: e.target.value })}
          />
        )}
      </Field>
      {f.headline.trim() ? (
        <>
          <Field label="Badge (e.g. Special Offer for Dibai)">
            {(id) => (
              <Input
                id={id}
                value={f.badge}
                maxLength={40}
                onChange={(e) => setF({ ...f, badge: e.target.value })}
              />
            )}
          </Field>
          <Field label="Subtitle (e.g. On your first food order)">
            {(id) => (
              <Input
                id={id}
                value={f.subtitle}
                maxLength={80}
                onChange={(e) => setF({ ...f, subtitle: e.target.value })}
              />
            )}
          </Field>
          <Field label="Button text (default: Order Now)">
            {(id) => (
              <Input
                id={id}
                value={f.ctaLabel}
                maxLength={20}
                onChange={(e) => setF({ ...f, ctaLabel: e.target.value })}
              />
            )}
          </Field>
        </>
      ) : null}
      <Field label="Opens">
        {(id) => (
          <Select
            id={id}
            value={f.linkType}
            onChange={(e) => setF({ ...f, linkType: e.target.value, linkId: "" })}
          >
            <option value="none">Nothing</option>
            <option value="restaurant">A restaurant</option>
            <option value="category">A food category</option>
          </Select>
        )}
      </Field>
      {f.linkType === "restaurant" ? (
        <Field label="Restaurant">
          {(id) => (
            <Select
              id={id}
              value={f.linkId}
              onChange={(e) => setF({ ...f, linkId: e.target.value })}
            >
              <option value="">Choose…</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {f.linkType === "category" ? (
        <Field label="Category">
          {(id) => (
            <Select
              id={id}
              value={f.linkId}
              onChange={(e) => setF({ ...f, linkId: e.target.value })}
            >
              <option value="">Choose…</option>
              {(categories.data?.categories ?? [])
                .flatMap((c) => [c, ...(c.children ?? [])])
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts">
          {(id) => (
            <Input
              id={id}
              type="datetime-local"
              value={f.startsAt}
              onChange={(e) => setF({ ...f, startsAt: e.target.value })}
            />
          )}
        </Field>
        <Field label="Ends">
          {(id) => (
            <Input
              id={id}
              type="datetime-local"
              value={f.endsAt}
              onChange={(e) => setF({ ...f, endsAt: e.target.value })}
            />
          )}
        </Field>
      </div>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={(!b && !f.fileId) || !f.title.trim() || (f.linkType !== "none" && !f.linkId)}
          loading={create.busy}
          onClick={() => create.run()}
        >
          {b ? "Save" : "Create"}
        </Button>
      </div>
    </Modal>
  );
}

function Banners() {
  const qc = useQueryClient();
  const scope = useScope();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const list = useQuery({ queryKey: ["banners"], queryFn: () => api.get("/v1/banners") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["banners"] });
  const toggle = useAction(
    async (b) => api.patch(`/v1/admin/banners/${b.id}`, { isActive: !b.isActive }),
    { onDone: refresh },
  );
  const remove = useAction(async (b) => api.delete(`/v1/admin/banners/${b.id}`), {
    onDone: refresh,
  });
  const banners = list.data?.banners ?? [];
  return (
    <>
      <Bar text="The big pictures at the top of the customers' home page.">
        <Button onClick={() => setCreating(true)}>
          <Icon name="plus" className="h-4 w-4" /> New banner
        </Button>
      </Bar>
      <QueryState query={list}>
        {banners.length === 0 ? (
          <Card>
            <Empty icon="megaphone">
              No banners yet. Banners show at the top of the customers&apos; home page.
            </Empty>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {banners.map((b) => (
              <li
                key={b.id}
                className="flex flex-col overflow-hidden rounded-[24px] border border-line bg-card shadow-soft dark:shadow-none"
              >
                <div
                  className={`relative aspect-[2/1] ${b.headline ? "bg-[linear-gradient(110deg,#B80F14,#F04423)]" : "bg-bg"} ${b.isActive ? "" : "grayscale"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
                  <img
                    src={b.imageUrl}
                    alt=""
                    loading="lazy"
                    className={
                      b.headline
                        ? "absolute bottom-0 right-0 h-full w-1/2 object-contain p-2"
                        : "h-full w-full object-cover"
                    }
                  />
                  {b.headline ? (
                    <span className="absolute inset-y-0 left-0 flex w-1/2 flex-col justify-center pl-4 text-white">
                      <span className="text-xs">{b.badge}</span>
                      <span className="lean break-words text-xl font-extrabold leading-tight">
                        {b.headline}
                      </span>
                      <span className="text-xs">{b.subtitle}</span>
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words text-[17px] font-extrabold leading-snug text-ink">
                      {b.title}
                    </p>
                    <Switch
                      label={`${b.title} on`}
                      checked={b.isActive}
                      disabled={toggle.busy}
                      onChange={() => toggle.run(b)}
                    />
                  </div>
                  <p className="mb-3 mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                    <RunBadge state={runState(b)} />
                    {b.startsAt ? `${dateTime(b.startsAt)} to ` : ""}
                    {b.endsAt
                      ? `${b.startsAt ? "" : "until "}${dateTime(b.endsAt)}`
                      : "No end date"}
                  </p>
                  <div className="mt-auto flex gap-2">
                    <Button variant="secondary" className="flex-1" onClick={() => setEditing(b)}>
                      <Icon name="edit" className="h-4 w-4" /> Edit
                    </Button>
                    <Button
                      variant="danger"
                      className="flex-1"
                      onClick={() => window.confirm("Delete this banner?") && remove.run(b)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {creating ? (
        <BannerForm
          restaurants={scope.restaurants}
          onClose={() => setCreating(false)}
          onDone={refresh}
        />
      ) : null}
      {editing ? (
        <BannerForm
          banner={editing}
          restaurants={scope.restaurants}
          onClose={() => setEditing(null)}
          onDone={refresh}
        />
      ) : null}
    </>
  );
}

export default function Catalog() {
  const [tab, setTab] = useState("categories");
  return (
    <>
      <PageHeader
        title="Categories and banners"
        actions={
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { value: "categories", label: "Categories" },
              { value: "banners", label: "Banners" },
            ]}
          />
        }
      />
      {tab === "categories" ? <Categories /> : <Banners />}
    </>
  );
}
