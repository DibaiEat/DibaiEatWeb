"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Button,
  Card,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  Select,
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
  const config = useQuery({ queryKey: ["config"], queryFn: () => api.get("/v1/config") });
  const items = (menu.data?.items ?? []).filter(
    (i) =>
      i.isActive &&
      i.isAvailable &&
      i.stockQty !== 0 &&
      (i.variants.length === 0 || i.variants.some((v) => v.isAvailable)),
  );
  const shown = items.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()));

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
        title="Point of sale"
        subtitle={`${scope.current.name} · in-store and phone orders`}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <Input
            aria-label="Search dishes"
            placeholder="Search dishes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-3"
          />
          <QueryState query={menu}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {shown.map((i) => (
                <DishCard key={i.id} item={i} onAdd={add} />
              ))}
            </div>
            {shown.length === 0 ? <Empty>No dishes found.</Empty> : null}
          </QueryState>
        </Card>

        <Card title="Bill" className="h-fit lg:sticky lg:top-4">
          {lines.length === 0 ? <Empty>Tap a dish to add it.</Empty> : null}
          {lines.map((l, idx) => (
            <div key={idx} className="mb-2 flex items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <div className="truncate text-ink">
                  {l.name}
                  {l.variantName ? ` (${l.variantName})` : ""}
                </div>
                {l.addons.length ? (
                  <div className="truncate text-xs text-faint">
                    + {l.addons.map((a) => a.name).join(", ")}
                  </div>
                ) : null}
                <div className="text-xs text-muted">{money(l.unit)} each</div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  className="!h-7 !w-7 !px-0"
                  aria-label="Fewer"
                  onClick={() => setQty(l, l.quantity - 1)}
                >
                  −
                </Button>
                <span className="w-6 text-center font-semibold">{l.quantity}</span>
                <Button
                  variant="secondary"
                  className="!h-7 !w-7 !px-0"
                  aria-label="More"
                  onClick={() => setQty(l, Math.min(50, l.quantity + 1))}
                >
                  +
                </Button>
              </div>
            </div>
          ))}
          <div className="my-3 space-y-0.5 border-t border-line pt-2 text-sm">
            <div className="flex justify-between text-muted">
              <span>Items</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Tax (estimate)</span>
              <span>{money(estTax)}</span>
            </div>
            <div className="flex justify-between font-bold text-ink">
              <span>Total (estimate)</span>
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
          <Field label="Paid by">
            {(id) => (
              <Select id={id} value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
              </Select>
            )}
          </Field>
          <Button
            className="w-full"
            disabled={lines.length === 0}
            loading={charge.busy}
            onClick={() => charge.run()}
          >
            Charge and complete
          </Button>
        </Card>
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

function DishCard({ item, onAdd }) {
  const [choosing, setChoosing] = useState(false);
  const needsChoice = item.variants.length > 0 || item.addons.length > 0;
  const sizes = item.variants.filter((v) => v.isAvailable);
  const from = sizes.length ? Math.min(...sizes.map((v) => v.pricePaise)) : item.pricePaise;
  return (
    <>
      <button
        type="button"
        onClick={() => (needsChoice ? setChoosing(true) : onAdd(item, null, []))}
        className="rounded-2xl border border-line bg-bg p-3.5 text-left transition hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-soft"
      >
        <div className="text-sm font-semibold text-ink">{item.name}</div>
        <div className="text-xs text-muted">
          {item.variants.length ? "from " : ""}
          {money(from)}
        </div>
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
        <Field label="Size / option">
          {(id) => (
            <Select id={id} value={variantId ?? ""} onChange={(e) => setVariantId(e.target.value)}>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {money(v.pricePaise)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {addons.length ? (
        <div className="mb-3">
          <span className="mb-1 block text-sm font-medium text-muted">Extras</span>
          {addons.map((a) => (
            <label key={a.id} className="flex items-center gap-2 py-0.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={picked.some((p) => p.id === a.id)}
                onChange={(e) =>
                  setPicked((p) => (e.target.checked ? [...p, a] : p.filter((x) => x.id !== a.id)))
                }
              />
              {a.name} · +{money(a.pricePaise)}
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
