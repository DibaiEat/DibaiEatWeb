"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { Icon } from "../components/icons.jsx";
import {
  Avatar,
  Button,
  Card,
  Choice,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  SearchBox,
  Tabs,
} from "../components/ui.jsx";
import NeedRestaurant from "../components/NeedRestaurant.jsx";
import { api } from "../lib/api.js";
import { money } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";
import { useScope } from "../state/scope.jsx";

/**
 * Point of sale: ring up an in-store / phone order. Prices and the tax are decided by the SERVER
 * when the sale is saved; the totals shown while building the bill are only an estimate.
 */
export default function Pos() {
  const scope = useScope();
  // Another restaurant starts with an empty bill: dishes of two restaurants cannot be one sale.
  return <PosBill key={scope.current?.id ?? "none"} scope={scope} />;
}

function PosBill({ scope }) {
  const restaurantId = scope.current?.id;
  const [lines, setLines] = useState([]);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("cash");
  const [customer, setCustomer] = useState("");
  const [receipt, setReceipt] = useState(null);
  // One idempotency key per bill: a double click or retry can never charge twice.
  const [key, setKey] = useState(() => crypto.randomUUID());

  const menu = useQuery({
    queryKey: ["menu", restaurantId],
    queryFn: () => api.get(`/v1/restaurants/${restaurantId}/menu`),
    enabled: Boolean(restaurantId),
  });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api.get("/v1/categories") });
  const [category, setCategory] = useState("");
  const bill = useRef(null);
  const config = useQuery({ queryKey: ["config"], queryFn: () => api.get("/v1/config") });
  const items = (menu.data?.items ?? []).filter(
    (i) =>
      i.isActive &&
      i.isAvailable &&
      i.stockQty !== 0 &&
      (i.variants.length === 0 || i.variants.some((v) => v.isAvailable)),
  );
  const categories = (cats.data?.categories ?? [])
    .flatMap((c) => [c, ...(c.children ?? [])])
    .filter((c) => items.some((i) => i.categoryId === c.id));
  const shown = items.filter(
    (i) =>
      (!category || i.categoryId === category) &&
      i.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const inBill = (id) => lines.reduce((n, l) => n + (l.itemId === id ? l.quantity : 0), 0);
  const pieces = lines.reduce((n, l) => n + l.quantity, 0);

  const lineKey = (l) =>
    `${l.itemId}|${l.variantId ?? ""}|${l.addons
      .map((a) => a.id)
      .sort()
      .join(",")}`;
  function add(item, variant, addons) {
    const unit =
      (variant?.pricePaise ?? item.pricePaise) + addons.reduce((s, a) => s + a.pricePaise, 0);
    const next = {
      itemId: item.id,
      name: item.name,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      addons,
      unit,
      quantity: 1,
    };
    setLines((ls) => {
      const found = ls.find((l) => lineKey(l) === lineKey(next));
      return found
        ? ls.map((l) => (l === found ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l))
        : [...ls, next];
    });
  }
  const setQty = (l, q) =>
    setLines((ls) =>
      ls.map((x) => (x === l ? { ...x, quantity: q } : x)).filter((x) => x.quantity > 0),
    );

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.unit * l.quantity, 0), [lines]);
  const estTax = Math.floor((subtotal * (config.data?.taxRateBps ?? 0) + 5000) / 10000);

  const charge = useAction(
    async () =>
      api.post(
        `/v1/restaurants/${restaurantId}/pos/orders`,
        {
          paymentMethod: method,
          ...(customer.trim() ? { customerName: customer.trim() } : {}),
          items: lines.map((l) => ({
            itemId: l.itemId,
            quantity: l.quantity,
            ...(l.variantId ? { variantId: l.variantId } : {}),
            ...(l.addons.length
              ? { addons: l.addons.map((a) => ({ addonId: a.id, quantity: 1 })) }
              : {}),
          })),
        },
        { "Idempotency-Key": key },
      ),
    {
      done: null, // the bill shows up
      onDone: ({ order }) => {
        setReceipt(order);
        setLines([]);
        setCustomer("");
        setKey(crypto.randomUUID());
        menu.refetch();
      },
    },
  );

  if (!restaurantId) return <NeedRestaurant loading={scope.isLoading} />;

  return (
    <>
      <PageHeader
        title="Counter sale"
        subtitle={`${scope.current.name} · in-store and phone orders`}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <SearchBox
              aria-label="Search dishes"
              placeholder="Search a dish…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {categories.length > 1 ? (
              <Tabs
                value={category}
                onChange={setCategory}
                options={[
                  { value: "", label: "All" },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            ) : null}
          </div>
          <QueryState query={menu}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 2xl:grid-cols-4">
              {shown.map((i) => (
                <DishCard key={i.id} item={i} count={inBill(i.id)} onAdd={add} />
              ))}
            </div>
            {shown.length === 0 ? <Empty icon="menu">No dishes found.</Empty> : null}
          </QueryState>
        </div>

        {pieces > 0 ? (
          <button
            type="button"
            onClick={() => bill.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="sticky bottom-[calc(16px+env(safe-area-inset-bottom))] z-20 ml-16 flex h-14 items-center justify-between gap-3 rounded-full bg-brand-600 px-5 font-extrabold text-white shadow-lg shadow-black/25 md:ml-0 lg:hidden"
          >
            <span>
              {pieces} {pieces === 1 ? "item" : "items"} · {money(subtotal + estTax)}
            </span>
            <span className="flex items-center gap-1.5">
              Bill <Icon name="down" className="h-4 w-4" />
            </span>
          </button>
        ) : null}

        <div ref={bill} className="scroll-mt-20 lg:sticky lg:top-6">
          <Card title="Bill">
            {lines.length === 0 ? <Empty icon="pos">Tap a dish to add it.</Empty> : null}
            {lines.map((l) => (
              <div
                key={lineKey(l)}
                className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="break-words font-bold leading-snug text-ink">
                    {l.name}
                    {l.variantName ? ` (${l.variantName})` : ""}
                  </p>
                  {l.addons.length ? (
                    <p className="break-words text-xs text-muted">
                      + {l.addons.map((a) => a.name).join(", ")}
                    </p>
                  ) : null}
                  <p className="text-[13px] text-muted">{money(l.unit * l.quantity)}</p>
                </div>
                <div className="flex shrink-0 items-center rounded-full border border-line">
                  <button
                    type="button"
                    className="h-10 w-10 text-lg font-extrabold text-brand-600"
                    aria-label={`One ${l.name} fewer`}
                    onClick={() => setQty(l, l.quantity - 1)}
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-extrabold">{l.quantity}</span>
                  <button
                    type="button"
                    className="h-10 w-10 text-lg font-extrabold text-brand-600"
                    aria-label={`One ${l.name} more`}
                    onClick={() => setQty(l, Math.min(50, l.quantity + 1))}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            <div className="my-4 space-y-1 text-sm">
              <div className="flex justify-between text-muted">
                <span>Items</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="flex justify-between text-muted">
                <span>Tax (estimate)</span>
                <span>{money(estTax)}</span>
              </div>
              <div className="flex justify-between pt-1 text-xl font-extrabold text-ink">
                <span>Total</span>
                <span>{money(subtotal + estTax)}</span>
              </div>
            </div>
            <Field label="Customer name (optional)">
              {(id) => (
                <Input
                  id={id}
                  value={customer}
                  maxLength={100}
                  onChange={(e) => setCustomer(e.target.value)}
                />
              )}
            </Field>
            <Choice
              label="Paid by"
              value={method}
              onChange={setMethod}
              options={[
                { value: "cash", label: "Cash" },
                { value: "upi", label: "UPI" },
              ]}
            />
            <Button
              className="!h-12 w-full !text-base"
              disabled={lines.length === 0}
              loading={charge.busy}
              onClick={() => charge.run()}
            >
              {method === "cash" ? "Cash received, finish" : "UPI received, finish"}
            </Button>
          </Card>
        </div>
      </div>

      {receipt ? (
        <Modal title={`Sale #${receipt.orderNumber}`} onClose={() => setReceipt(null)}>
          {receipt.items?.map((i) => (
            <div key={i.id} className="flex justify-between text-sm">
              <span className="text-ink">
                {i.quantity} × {i.name}
                {i.variantName ? ` (${i.variantName})` : ""}
              </span>
              <span className="text-muted">{money(i.lineTotalPaise)}</span>
            </div>
          ))}
          <div className="mt-3 space-y-0.5 border-t border-line pt-2 text-sm">
            <div className="flex justify-between text-muted">
              <span>Items</span>
              <span>{money(receipt.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Tax</span>
              <span>{money(receipt.taxPaise)}</span>
            </div>
            <div className="flex justify-between text-lg font-bold text-ink">
              <span>Total</span>
              <span>{money(receipt.totalPaise)}</span>
            </div>
          </div>
          <Button className="mt-4 w-full" onClick={() => setReceipt(null)}>
            New sale
          </Button>
        </Modal>
      ) : null}
    </>
  );
}

function DishCard({ item, count, onAdd }) {
  const [choosing, setChoosing] = useState(false);
  const needsChoice = item.variants.length > 0 || item.addons.length > 0;
  const sizes = item.variants.filter((v) => v.isAvailable);
  const from = sizes.length ? Math.min(...sizes.map((v) => v.pricePaise)) : item.pricePaise;
  return (
    <>
      <button
        type="button"
        onClick={() => (needsChoice ? setChoosing(true) : onAdd(item, null, []))}
        className={`relative flex flex-col overflow-hidden rounded-[22px] border-2 bg-card text-left shadow-soft transition hover:-translate-y-0.5 hover:border-brand-600 dark:shadow-none ${count ? "border-brand-600" : "border-line"}`}
      >
        <Avatar
          square
          name={item.name}
          src={item.imageUrl}
          className="aspect-[4/3] h-auto w-full !rounded-none !text-3xl"
        />
        {count ? (
          <span className="absolute right-2 top-2 flex h-8 min-w-8 items-center justify-center rounded-full bg-brand-600 px-2 text-sm font-extrabold text-white shadow">
            {count}
          </span>
        ) : null}
        <span className="flex flex-1 flex-col p-3">
          <span className="break-words text-sm font-bold leading-snug text-ink md:text-[15px]">
            {item.name}
          </span>
          <span className="mt-auto pt-1 text-[15px] font-extrabold text-brand-600">
            {item.variants.length ? (
              <span className="text-[13px] font-normal text-muted">from </span>
            ) : null}
            {money(from)}
          </span>
        </span>
      </button>
      {choosing ? <Chooser item={item} onAdd={onAdd} onClose={() => setChoosing(false)} /> : null}
    </>
  );
}

function Chooser({ item, onAdd, onClose }) {
  const variants = item.variants.filter((v) => v.isAvailable);
  const [variantId, setVariantId] = useState(
    variants.find((v) => v.isDefault)?.id ?? variants[0]?.id ?? null,
  );
  const [picked, setPicked] = useState([]);
  const addons = item.addons.filter((a) => a.isAvailable);
  return (
    <Modal title={item.name} onClose={onClose}>
      {variants.length ? (
        <Choice
          label="Size / option"
          value={variantId}
          onChange={setVariantId}
          options={variants.map((v) => ({ value: v.id, label: v.name, sub: money(v.pricePaise) }))}
        />
      ) : null}
      {addons.length ? (
        <div className="mb-3">
          <span className="mb-1 block text-sm font-bold text-ink">Extras</span>
          {addons.map((a) => (
            <label
              key={a.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-line text-[15px] text-ink last:border-0"
            >
              <input
                type="checkbox"
                checked={picked.some((p) => p.id === a.id)}
                onChange={(e) =>
                  setPicked((p) => (e.target.checked ? [...p, a] : p.filter((x) => x.id !== a.id)))
                }
              />
              <span className="flex-1 break-words">{a.name}</span>
              <span className="font-bold">+{money(a.pricePaise)}</span>
            </label>
          ))}
        </div>
      ) : null}
      <Button
        className="w-full"
        onClick={() => {
          onAdd(item, variants.find((v) => v.id === variantId) ?? null, picked);
          onClose();
        }}
      >
        Add to bill
      </Button>
    </Modal>
  );
}
