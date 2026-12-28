"use client";

import { NUTRIENTS, parseNutrient } from "#shared";
import { useSiteConfig } from "@/core/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ImageUpload } from "../components/ImageUpload.jsx";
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
    <div className="mb-1 rounded-lg border border-line px-3 py-1.5 text-sm">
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
          <span className="text-ink">
            {row.name} · {money(row.pricePaise)}
            {!isVariant && row.maxQty > 1 ? ` · up to ${row.maxQty}` : ""}
          </span>
          <span className="flex items-center gap-1">
            <label className="mr-2 flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                aria-label={`${row.name} available`}
                checked={row.isAvailable}
                disabled={change.busy}
                onChange={() => change.run({ isAvailable: !row.isAvailable })}
              />
              {row.isAvailable ? "On" : "Off"}
            </label>
            <Button
              variant="ghost"
              aria-label={`Edit ${row.name}`}
              onClick={() =>
                setF({
                  name: row.name,
                  price: String(row.pricePaise / 100),
                  maxQty: String(row.maxQty ?? 1),
                })
              }
            >
              Edit
            </Button>
            <Button variant="ghost" onClick={onRemove}>
              Remove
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
    <div className="mb-4">
      <h3 className="mb-1 text-sm font-semibold text-ink">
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
      <div className="mt-2 flex gap-2">
        <Input
          placeholder="Name"
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        <Input
          className="w-28"
          placeholder="₹ price"
          inputMode="decimal"
          value={f.price}
          onChange={(e) => setF({ ...f, price: e.target.value })}
        />
        {!isVariant ? (
          <Input
            className="w-20"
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
    </div>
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
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="Name">
          {(id) => <Input id={id} value={f.name} onChange={set("name")} maxLength={120} />}
        </Field>
        <Field label="Price (₹)">
          {(id) => <Input id={id} inputMode="decimal" value={f.price} onChange={set("price")} />}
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
        <div className="flex items-center gap-6 text-sm text-ink max-md:mb-4 md:pt-6">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={f.isVeg}
              onChange={(e) => setF({ ...f, isVeg: e.target.checked })}
            />{" "}
            Vegetarian
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={f.isAvailable}
              onChange={(e) => setF({ ...f, isAvailable: e.target.checked })}
            />{" "}
            Available
          </label>
        </div>
        <Field label="Stock" hint="empty = unlimited">
          {(id) => <Input id={id} inputMode="numeric" value={f.stock} onChange={set("stock")} />}
        </Field>
        <Field label="Low-stock alert at" hint="you are warned at or below this">
          {(id) => (
            <Input id={id} inputMode="numeric" value={f.threshold} onChange={set("threshold")} />
          )}
        </Field>
      </div>
      <Field label="Description">
        {(id) => (
          <Textarea id={id} value={f.description} maxLength={1000} onChange={set("description")} />
        )}
      </Field>
      {canStateNutrition ? (
        <fieldset className="mb-4">
          <legend className="mb-2 text-sm font-semibold text-ink">
            Nutrition per serving{" "}
            <span className="font-normal text-muted">
              (only figures the restaurant gave you; empty = not shown)
            </span>
          </legend>
          <div className="grid grid-cols-2 gap-x-4 md:grid-cols-4">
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
      <ImageUpload
        purpose="menu_item"
        restaurantId={restaurantId}
        current={item?.imageUrl}
        onUploaded={(fileId) => setF((s) => ({ ...s, fileId }))}
      />

      {editing ? (
        <>
          <Children item={item} restaurantId={restaurantId} kind="variants" onChanged={onChanged} />
          <Children item={item} restaurantId={restaurantId} kind="addons" onChanged={onChanged} />
        </>
      ) : (
        <p className="mb-3 text-xs text-muted">Save the dish first, then add sizes and extras.</p>
      )}

      <div className="flex justify-between gap-2">
        {editing ? (
          <Button
            variant="danger"
            loading={deactivate.busy}
            onClick={() => window.confirm("Remove this dish from the menu?") && deactivate.run()}
          >
            Remove dish
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            disabled={!f.name.trim() || !(Number(f.price) > 0) || badDiscount || badNutrition}
            loading={save.busy}
            onClick={() => save.run()}
          >
            {editing ? "Save changes" : "Create dish"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const TRUE = ["yes", "y", "true", "1", "veg"];
const BASE_HEADERS = ["name", "description", "category", "price", "veg", "available", "stock"];

function ImportExport({ restaurantId, onImported }) {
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
    <Card title="Import and export">
      <Notice>{parseError}</Notice>
      <p className="mb-3 text-sm text-muted">
        Use a CSV file (Excel opens and saves CSV). Columns:{" "}
        <span className="font-mono text-xs">{HEADERS.join(", ")}</span>. Prices are in rupees.
        Dishes whose name already exists are skipped. Text cannot start with = + - or @.
      </p>
      <div className="flex flex-wrap items-center gap-3">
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
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={importer.busy}
          onChange={onFile}
          className="text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-solid file:border-line file:bg-card file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
        />
      </div>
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
    </Card>
  );
}

export default function Menu() {
  const qc = useQueryClient();
  const scope = useScope();
  const restaurantId = scope.current?.id;
  const [tab, setTab] = useState("items");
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

  const columns = [
    {
      key: "name",
      header: "Dish",
      render: (i) => (
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-sm border ${i.isVeg ? "border-green-600 bg-green-600" : "border-red-600 bg-red-600"}`}
          />
          <span className="font-semibold">{i.name}</span>
        </div>
      ),
    },
    {
      key: "cat",
      header: "Category",
      render: (i) => <span className="text-muted">{names.get(i.categoryId) ?? "-"}</span>,
    },
    {
      key: "price",
      header: "Price",
      render: (i) =>
        i.variants.length ? (
          `from ${money(Math.min(...i.variants.map((v) => v.pricePaise)))}`
        ) : (
          <>
            {money(i.pricePaise)}{" "}
            {hasDiscount(i) ? <s className="text-xs text-faint">{money(i.mrpPaise)}</s> : null}
          </>
        ),
    },
    {
      key: "stock",
      header: "Stock",
      render: (i) =>
        i.stockQty === null ? (
          <span className="text-faint">unlimited</span>
        ) : (
          <span
            className={
              i.lowStockThreshold !== null && i.stockQty <= i.lowStockThreshold
                ? "font-semibold text-red-600"
                : ""
            }
          >
            {i.stockQty}
          </span>
        ),
    },
    {
      key: "avail",
      header: "Available",
      render: (i) => (
        <label className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={i.isAvailable}
            disabled={toggle.busy}
            onChange={() => toggle.run(i)}
            aria-label={`${i.name} available`}
          />
          {i.isAvailable ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
        </label>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Menu and stock"
        subtitle={scope.current.name}
        actions={
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: "items", label: "Dishes" },
                { value: "import", label: "Import / export" },
              ]}
            />
            <Button onClick={() => setEditing("new")}>New dish</Button>
          </>
        }
      />
      {tab === "items" ? (
        <Card>
          <QueryState query={menu}>
            <Table
              columns={columns}
              rows={items}
              onRowClick={setEditing}
              empty="No dishes yet. Add one or import a CSV."
            />
          </QueryState>
        </Card>
      ) : (
        <ImportExport restaurantId={restaurantId} onImported={refresh} />
      )}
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
