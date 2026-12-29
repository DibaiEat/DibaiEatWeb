"use client";

import { NUTRIENTS, parseNutrient } from "#shared";
import { useSiteConfig } from "@/core/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Icon } from "../components/icons.jsx";
import { ImageUpload } from "../components/ImageUpload.jsx";
import {
  Avatar,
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
  Switch,
  SwitchRow,
  Table,
  Tabs,
  Textarea,
} from "../components/ui.jsx";
import NeedRestaurant from "../components/NeedRestaurant.jsx";
import { api } from "../lib/api.js";
import { downloadText, money, number, parseCsv, toCsv } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

const flatten = (tree) =>
  tree.flatMap((r) => [
    { id: r.id, name: r.name },
    ...(r.children ?? []).map((c) => ({ id: c.id, name: `${r.name} › ${c.name}` })),
  ]);
const optionalInt = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

const rupees = (v) => Math.round(Number(v) * 100);
/** The crossed-out price only counts when it is higher than what the customer pays. */
const hasDiscount = (i) => Number.isInteger(i?.mrpPaise) && i.mrpPaise > i.pricePaise;

/** Few left: at or below the number the restaurant chose. */
const isLow = (i) =>
  i.stockQty !== null && i.lowStockThreshold !== null && i.stockQty <= i.lowStockThreshold;

/** What a customer pays; with sizes, for the cheapest one. */
const Price = ({ item: i }) => (
  <span className="whitespace-nowrap text-[15px] font-extrabold text-ink">
    {i.variants.length ? (
      <>
        <span className="text-[13px] font-normal text-muted">from </span>
        {money(Math.min(...i.variants.map((v) => v.pricePaise)))}
      </>
    ) : (
      <>
        {money(i.pricePaise)}{" "}
        {hasDiscount(i) ? (
          <s className="text-xs font-normal text-faint">{money(i.mrpPaise)}</s>
        ) : null}
      </>
    )}
  </span>
);

/** The green (vegetarian) or red mark that every menu in India carries. */
const VegMark = ({ veg }) => (
  <span
    role="img"
    aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
    className={`mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-2 bg-white ${veg ? "border-green-700" : "border-red-700"}`}
  >
    <span className={`h-1.5 w-1.5 rounded-full ${veg ? "bg-green-700" : "bg-red-700"}`} />
  </span>
);

/** One size or extra: name and price can be corrected, and it can be switched off for a while. */
function ChildRow({ row, base, isVariant, onChanged, onRemove }) {
  const [f, setF] = useState(null); // null = not being edited
  const change = useAction(async (patch) => api.patch(`${base}/${row.id}`, patch), {
    onDone: () => {
      setF(null);
      onChanged();
    },
  });
  const save = () =>
    change.run({
      name: f.name.trim(),
      pricePaise: rupees(f.price),
      ...(isVariant ? {} : { maxQty: Number(f.maxQty) || 1 }),
    });
  return (
    <div className="border-b border-line py-2 text-sm last:border-0">
      {f ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-32 flex-1"
            aria-label="Name"
            maxLength={60}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
          <Input
            className="!w-28"
            aria-label="Price (₹)"
            inputMode="decimal"
            value={f.price}
            onChange={(e) => setF({ ...f, price: e.target.value })}
          />
          {isVariant ? null : (
            <Input
              className="!w-20"
              aria-label="Most per dish"
              inputMode="numeric"
              value={f.maxQty}
              onChange={(e) => setF({ ...f, maxQty: e.target.value })}
            />
          )}
          <Button variant="ghost" onClick={() => setF(null)}>
            Cancel
          </Button>
          <Button
            disabled={!f.name.trim() || !(Number(f.price) >= 0) || f.price === ""}
            loading={change.busy}
            onClick={save}
          >
            Save
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 break-words font-bold text-ink">
            {row.name}
            <span className="block text-[13px] font-normal text-muted">
              {money(row.pricePaise)}
              {!isVariant && row.maxQty > 1 ? ` · up to ${row.maxQty}` : ""}
            </span>
          </span>
          <span className="flex items-center gap-1">
            <Switch
              label={`${row.name} available`}
              checked={row.isAvailable}
              disabled={change.busy}
              onChange={(isAvailable) => change.run({ isAvailable })}
            />
            <Button
              variant="ghost"
              className="!px-2.5"
              aria-label={`Edit ${row.name}`}
              onClick={() =>
                setF({
                  name: row.name,
                  price: String(row.pricePaise / 100),
                  maxQty: String(row.maxQty ?? 1),
                })
              }
            >
              <Icon name="edit" className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              className="!px-2.5"
              aria-label={`Remove ${row.name}`}
              onClick={onRemove}
            >
              <Icon name="x" className="h-4 w-4" />
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

function Children({ item, restaurantId, kind, onChanged }) {
  const isVariant = kind === "variants";
  const [f, setF] = useState({ name: "", price: "", maxQty: "1" });
  const base = `/v1/restaurants/${restaurantId}/items/${item.id}/${kind}`;
  const add = useAction(
    async () =>
      api.post(base, {
        name: f.name.trim(),
        pricePaise: Math.round(Number(f.price) * 100),
        ...(isVariant ? {} : { maxQty: Number(f.maxQty) || 1 }),
      }),
    {
      onDone: () => {
        setF({ name: "", price: "", maxQty: "1" });
        onChanged();
      },
    },
  );
  const remove = useAction(async (id) => api.delete(`${base}/${id}`), { onDone: onChanged });
  const list = isVariant ? item.variants : item.addons;
  return (
    <section className="rounded-[20px] border border-line p-4">
      <h3 className="lean text-[17px] font-extrabold text-title">
        {isVariant ? "Sizes / options" : "Extras (add-ons)"}
      </h3>
      <p className="mb-2 text-xs text-muted">
        {isVariant
          ? "If you add options, customers must pick one and its price replaces the dish price."
          : "Optional extras customers can add."}
      </p>
      {list.map((x) => (
        <ChildRow
          key={x.id}
          row={x}
          base={base}
          isVariant={isVariant}
          onChanged={onChanged}
          onRemove={() => window.confirm(`Remove ${x.name}?`) && remove.run(x.id)}
        />
      ))}
      <div className="mt-3 flex flex-wrap gap-2">
        <Input
          aria-label="Name"
          className="min-w-[9rem] flex-[2]"
          placeholder={isVariant ? "Large" : "Extra cheese"}
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        <Input
          aria-label="Price (₹)"
          className="min-w-[5rem] flex-1"
          placeholder="₹ price"
          inputMode="decimal"
          value={f.price}
          onChange={(e) => setF({ ...f, price: e.target.value })}
        />
        {!isVariant ? (
          <Input
            aria-label="Most per dish"
            className="!w-16"
            placeholder="max"
            inputMode="numeric"
            value={f.maxQty}
            onChange={(e) => setF({ ...f, maxQty: e.target.value })}
          />
        ) : null}
        <Button
          variant="secondary"
          disabled={!f.name.trim() || f.price === ""}
          loading={add.busy}
          onClick={() => add.run()}
        >
          Add
        </Button>
      </div>
    </section>
  );
}

const NUTRIENT_LABELS = {
  calories: "Calories",
  protein: "Protein",
  carbs: "Carbohydrates",
  fat: "Fat",
};
/** What was typed, as numbers. `undefined` marks something that is not a usable number. */
const readNutrition = (typed) =>
  Object.fromEntries(NUTRIENTS.map((n) => [n.key, parseNutrient(n, typed[n.key])]));

function ItemEditor({ item, restaurantId, categories, onClose, onChanged }) {
  const editing = Boolean(item);
  const [f, setF] = useState({
    name: item?.name ?? "",
    description: item?.description ?? "",
    categoryId: item?.categoryId ?? "",
    // As in the vendor app: the normal price, and a lower discount price if there is one.
    price: item ? String((hasDiscount(item) ? item.mrpPaise : item.pricePaise) / 100) : "",
    discount: hasDiscount(item) ? String(item.pricePaise / 100) : "",
    isVeg: item?.isVeg ?? true,
    isAvailable: item?.isAvailable ?? true,
    stock: item?.stockQty ?? "",
    threshold: item?.lowStockThreshold ?? "",
    fileId: "",
  });
  const { nutrition: canStateNutrition } = useSiteConfig();
  const [nutrition, setNutrition] = useState(() =>
    Object.fromEntries(NUTRIENTS.map(({ key }) => [key, String(item?.nutrition?.[key] ?? "")])),
  );
  const stated = readNutrition(nutrition);
  const badNutrition = canStateNutrition && Object.values(stated).includes(undefined);
  const [stockAtStart, setStockAtStart] = useState(optionalInt(item?.stockQty));
  const badDiscount =
    f.discount !== "" && !(Number(f.discount) > 0 && Number(f.discount) < Number(f.price));
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const base = `/v1/restaurants/${restaurantId}/items`;

  const save = useAction(
    async () => {
      const body = {
        name: f.name.trim(),
        pricePaise: rupees(f.discount === "" ? f.price : f.discount),
        mrpPaise: f.discount === "" ? null : rupees(f.price),
        isVeg: f.isVeg,
        isAvailable: f.isAvailable,
        // Orders lower the stock while this form is open: send it only when it was changed here.
        ...(editing && optionalInt(f.stock) === stockAtStart
          ? {}
          : { stockQty: optionalInt(f.stock) }),
        lowStockThreshold: optionalInt(f.threshold),
        categoryId: f.categoryId || null,
        description: f.description.trim() || null,
        ...(canStateNutrition ? { nutrition: stated } : {}),
        ...(f.fileId ? { imageFileId: f.fileId } : {}),
      };
      return editing ? api.patch(`${base}/${item.id}`, body) : api.post(base, body);
    },
    {
      onDone: () => {
        setStockAtStart(optionalInt(f.stock));
        onChanged();
        if (!editing) onClose();
      },
    },
  );
  const deactivate = useAction(async () => api.delete(`${base}/${item.id}`), {
    onDone: () => {
      onChanged();
      onClose();
    },
  });

  return (
    <Modal title={editing ? `Edit · ${item.name}` : "New dish"} onClose={onClose} wide>
      <div className="grid gap-x-6 md:grid-cols-[250px_minmax(0,1fr)]">
        <div className="mb-4">
          <ImageUpload
            purpose="menu_item"
            label="Photo"
            restaurantId={restaurantId}
            current={item?.imageUrl}
            onUploaded={(fileId) => setF((s) => ({ ...s, fileId }))}
          />
          <SwitchRow
            className="mb-2"
            title="Available"
            hint="Off: customers cannot order it"
            checked={f.isAvailable}
            onChange={(isAvailable) => setF({ ...f, isAvailable })}
          />
          <SwitchRow
            title="Vegetarian"
            checked={f.isVeg}
            onChange={(isVeg) => setF({ ...f, isVeg })}
          />
        </div>
        <div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Name">
              {(id) => <Input id={id} value={f.name} onChange={set("name")} maxLength={120} />}
            </Field>
            <Field label="Price (₹)">
              {(id) => (
                <Input id={id} inputMode="decimal" value={f.price} onChange={set("price")} />
              )}
            </Field>
            <Field
              label="Discount price (₹)"
              hint="leave empty for no discount; with one, customers see the price above crossed out"
              error={badDiscount ? "Must be lower than the price." : null}
            >
              {(id) => (
                <Input id={id} inputMode="decimal" value={f.discount} onChange={set("discount")} />
              )}
            </Field>
            <Field label="Category">
              {(id) => (
                <Select id={id} value={f.categoryId} onChange={set("categoryId")}>
                  <option value="">(none)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Stock" hint="empty = unlimited">
              {(id) => (
                <Input id={id} inputMode="numeric" value={f.stock} onChange={set("stock")} />
              )}
            </Field>
            <Field label="Low-stock alert at" hint="you are warned at or below this">
              {(id) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  value={f.threshold}
                  onChange={set("threshold")}
                />
              )}
            </Field>
          </div>
          <Field label="Description">
            {(id) => (
              <Textarea
                id={id}
                value={f.description}
                maxLength={1000}
                onChange={set("description")}
              />
            )}
          </Field>
          {canStateNutrition ? (
            <fieldset className="mb-4">
              <legend className="mb-2 text-sm font-bold text-ink">
                Nutrition per serving{" "}
                <span className="font-normal text-muted">
                  (only figures the restaurant gave you; empty = not shown)
                </span>
              </legend>
              <div className="grid grid-cols-2 gap-x-4 lg:grid-cols-4">
                {NUTRIENTS.map(({ key, unit }) => (
                  <Field
                    key={key}
                    label={`${NUTRIENT_LABELS[key]} (${unit})`}
                    error={stated[key] === undefined ? "Not a valid number." : null}
                  >
                    {(id) => (
                      <Input
                        id={id}
                        inputMode="decimal"
                        maxLength={5}
                        value={nutrition[key]}
                        onChange={(e) => setNutrition((n) => ({ ...n, [key]: e.target.value }))}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </fieldset>
          ) : null}
        </div>
      </div>

      {editing ? (
        <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
          <Children item={item} restaurantId={restaurantId} kind="variants" onChanged={onChanged} />
          <Children item={item} restaurantId={restaurantId} kind="addons" onChanged={onChanged} />
        </div>
      ) : (
        <p className="mb-3 text-sm text-muted">Save the dish first, then add sizes and extras.</p>
      )}

      <div className="form-actions">
        {editing ? (
          <Button
            variant="danger"
            className="mr-auto"
            loading={deactivate.busy}
            onClick={() => window.confirm("Remove this dish from the menu?") && deactivate.run()}
          >
            Remove
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button
          disabled={!f.name.trim() || !(Number(f.price) > 0) || badDiscount || badNutrition}
          loading={save.busy}
          onClick={() => save.run()}
        >
          {editing ? "Save" : "Create dish"}
        </Button>
      </div>
    </Modal>
  );
}

const TRUE = ["yes", "y", "true", "1", "veg"];
const BASE_HEADERS = ["name", "description", "category", "price", "veg", "available", "stock"];

function ImportExport({ restaurantId, onImported, onClose }) {
  const [result, setResult] = useState(null);
  const [parseError, setParseError] = useState(null);
  const { nutrition: canStateNutrition } = useSiteConfig();
  const nutrients = canStateNutrition ? NUTRIENTS : [];
  const HEADERS = [...BASE_HEADERS, ...nutrients.map((n) => n.key)];
  const exporter = useAction(async () => {
    const { rows } = await api.get(`/v1/restaurants/${restaurantId}/menu/export`);
    const lines = [
      HEADERS,
      ...rows.map((r) => [
        r.name,
        r.description ?? "",
        r.category ?? "",
        r.pricePaise / 100,
        r.isVeg ? "yes" : "no",
        r.isAvailable ? "yes" : "no",
        r.stockQty ?? "",
        ...nutrients.map((n) => r.nutrition?.[n.key] ?? ""),
      ]),
    ];
    downloadText("menu.csv", toCsv(lines));
  });
  const importer = useAction(
    async (rows) => api.post(`/v1/restaurants/${restaurantId}/menu/import`, { rows }),
    {
      done: null, // the page itself says what was added
      onDone: (r) => {
        setResult(r);
        onImported();
      },
    },
  );

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setResult(null);
    setParseError(null);
    if (!file) return;
    if (file.size > 500_000) return setParseError("The file is too large (max 500 KB).");
    const [head, ...body] = parseCsv(await file.text());
    const idx = Object.fromEntries((head ?? []).map((h, i) => [String(h).trim().toLowerCase(), i]));
    if (idx.name === undefined || idx.price === undefined)
      return setParseError("The first row must contain at least the columns: name, price.");
    if (body.length === 0) return setParseError("The file has no data rows.");
    if (body.length > 300) return setParseError("Import at most 300 dishes at a time.");
    const get = (r, k) => (idx[k] === undefined ? "" : String(r[idx[k]] ?? "").trim());
    const rows = body.map((r) => {
      const price = Number(get(r, "price"));
      const stock = get(r, "stock");
      const stated = nutrients
        .filter((n) => get(r, n.key) !== "")
        // -1 lets the server name the row whose number cannot be read
        .map((n) => [n.key, parseNutrient(n, get(r, n.key)) ?? -1]);
      return {
        name: get(r, "name"),
        pricePaise: Number.isFinite(price) ? Math.round(price * 100) : -1,
        ...(get(r, "description") ? { description: get(r, "description") } : {}),
        ...(get(r, "category") ? { category: get(r, "category") } : {}),
        ...(get(r, "veg") ? { isVeg: TRUE.includes(get(r, "veg").toLowerCase()) } : {}),
        ...(get(r, "available")
          ? { isAvailable: TRUE.includes(get(r, "available").toLowerCase()) }
          : {}),
        ...(stock !== "" ? { stockQty: Number(stock) } : {}),
        ...(stated.length ? { nutrition: Object.fromEntries(stated) } : {}),
      };
    });
    importer.run(rows);
  }

  return (
    <Modal title="Import and export" onClose={onClose}>
      <Notice>{parseError}</Notice>
      <p className="mb-3 text-sm text-muted">
        Use a CSV file (Excel opens and saves CSV). Columns:{" "}
        <span className="font-mono text-xs">{HEADERS.join(", ")}</span>. Prices are in rupees.
        Dishes whose name already exists are skipped. Text cannot start with = + - or @.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button variant="secondary" loading={exporter.busy} onClick={() => exporter.run()}>
          Export menu (CSV)
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            downloadText(
              "menu-template.csv",
              toCsv([
                HEADERS,
                ["Paneer Tikka", "Smoky and soft", "Starters", 249, "yes", "yes", 20],
              ]),
            )
          }
        >
          Download template
        </Button>
      </div>
      <label className="flex cursor-pointer flex-col items-center rounded-[20px] border-2 border-dashed border-line bg-bg p-6 text-center text-sm text-muted focus-within:border-brand-600 hover:border-brand-600">
        <Icon name="list" className="mb-1 h-8 w-8 text-brand-600" />
        <b className="text-ink">{importer.busy ? "Importing…" : "Choose a CSV file to import"}</b>
        Up to 300 dishes at a time
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={importer.busy}
          onChange={onFile}
          className="sr-only"
        />
      </label>
      {result ? (
        <div className="mt-4">
          <Notice tone="green">
            {number(result.created)} dishes imported
            {result.errors.length ? `, ${result.errors.length} rows skipped` : ""}.
          </Notice>
          {result.errors.length ? (
            <ul className="max-h-48 overflow-auto text-sm text-muted">
              {result.errors.map((e) => (
                <li key={e.row}>
                  Row {e.row}: {e.error}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

export default function Menu() {
  const qc = useQueryClient();
  const scope = useScope();
  const restaurantId = scope.current?.id;
  const [importing, setImporting] = useState(false);
  const [show, setShow] = useState("all");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | item

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => api.get(`/v1/restaurants/${restaurantId}/menu`),
    enabled: Boolean(restaurantId),
  });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api.get("/v1/categories") });
  const categories = flatten(cats.data?.categories ?? []);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const refresh = () => qc.invalidateQueries({ queryKey: ["menu", restaurantId] });

  const toggle = useAction(
    async (item) =>
      api.patch(`/v1/restaurants/${restaurantId}/items/${item.id}`, {
        isAvailable: !item.isAvailable,
      }),
    { onDone: refresh },
  );
  const items = (menu.data?.items ?? []).filter((i) => i.isActive);
  const openItem =
    editing && editing !== "new" ? (items.find((i) => i.id === editing.id) ?? editing) : null;

  if (!restaurantId) return <NeedRestaurant loading={scope.isLoading} />;

  const needle = q.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (show === "all" || (show === "low" ? isLow(i) : !i.isAvailable)) &&
      (!category || i.categoryId === category) &&
      i.name.toLowerCase().includes(needle),
  );
  const used = categories.filter((c) => items.some((i) => i.categoryId === c.id));

  const columns = [
    {
      key: "name",
      header: "Dish",
      render: (i) => (
        <div className={`flex items-center gap-3 ${i.isAvailable ? "" : "opacity-60"}`}>
          <Avatar square name={i.name} src={i.imageUrl} className="h-14 w-14" />
          <div className="min-w-0">
            <p className="flex gap-2 font-bold leading-snug">
              <VegMark veg={i.isVeg} />
              <span className="min-w-0 break-words">{i.name}</span>
            </p>
            <p className="text-[13px] text-muted md:hidden">
              <Price item={i} />
              {names.has(i.categoryId) ? ` · ${names.get(i.categoryId)}` : ""}
            </p>
            {i.variants.length || i.addons.length ? (
              <p className="text-[13px] text-muted max-md:hidden">
                {[
                  i.variants.length ? `${i.variants.length} sizes` : null,
                  i.addons.length ? `${i.addons.length} extras` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "cat",
      header: "Category",
      phone: "hide",
      render: (i) => <span className="text-muted">{names.get(i.categoryId) ?? "—"}</span>,
    },
    {
      key: "price",
      header: "Price",
      phone: "hide",
      render: (i) => <Price item={i} />,
    },
    {
      key: "stock",
      header: "Stock",
      phone: "tag",
      render: (i) =>
        i.stockQty === null ? (
          <span className="text-faint max-md:hidden">Unlimited</span>
        ) : (
          <span
            className={
              isLow(i) || i.stockQty === 0 ? "font-bold text-red-600 dark:text-red-400" : ""
            }
          >
            {i.stockQty === 0 ? "Sold out" : `${i.stockQty} left`}
          </span>
        ),
    },
    {
      key: "avail",
      header: "Available",
      phone: "side",
      render: (i) => (
        <Switch
          label={`${i.name} available`}
          checked={i.isAvailable}
          disabled={toggle.busy}
          onChange={() => toggle.run(i)}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Menu and stock"
        subtitle={`${scope.current.name} · ${number(items.length)} dishes`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setImporting(true)}>
              Import / export
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Icon name="plus" className="h-4 w-4" /> New dish
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            { value: "low", label: "Low stock", count: items.filter(isLow).length },
            { value: "off", label: "Switched off" },
          ]}
        />
        <div className="flex w-full gap-3 md:w-auto">
          <SearchBox
            aria-label="Search dishes"
            placeholder="Search a dish…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-w-0 flex-1 md:!w-64"
          />
          <Select
            aria-label="Category"
            className="!w-36 shrink-0 !rounded-full md:!w-48"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {used.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <Card>
        <QueryState query={menu}>
          <Table
            columns={columns}
            rows={shown}
            onRowClick={setEditing}
            emptyIcon="menu"
            empty={
              items.length ? "No dish matches." : "No dishes yet. Add one, or import a CSV file."
            }
          />
        </QueryState>
      </Card>
      {importing ? (
        <ImportExport
          restaurantId={restaurantId}
          onImported={refresh}
          onClose={() => setImporting(false)}
        />
      ) : null}
      {editing ? (
        <ItemEditor
          key={editing === "new" ? "new" : editing.id}
          item={openItem}
          restaurantId={restaurantId}
          categories={categories}
          onClose={() => setEditing(null)}
          onChanged={refresh}
        />
      ) : null}
    </>
  );
}
