"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Modal,
  Notice,
  PageHeader,
  Table,
  Who,
  errorMessage,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { money, number } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const PER_PAGE = 25;
const joined = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** An account its owner closed: the server keeps an anonymous shell because orders point to it. */
const isDeleted = (c) => (c.email ?? "").endsWith("@deleted.invalid");

const columns = [
  {
    key: "name",
    header: "Customer",
    render: (c) => (
      <Who
        name={isDeleted(c) ? "Deleted account" : (c.name ?? "No name yet")}
        sub={
          isDeleted(c) ? (
            "Personal details erased"
          ) : (
            <>
              {c.email ?? "No email"}
              {/* where there is no column for it */}
              {c.phone ? <span className="block xl:hidden">{c.phone}</span> : null}
            </>
          )
        }
      />
    ),
  },
  {
    key: "phone",
    header: "Phone",
    phone: "hide",
    className: "lg:max-xl:hidden",
    render: (c) => c.phone ?? "—",
  },
  {
    key: "joinedAt",
    header: "Joined",
    phone: "tag",
    className: "lg:max-xl:hidden",
    render: (c) => (
      <span className="whitespace-nowrap text-muted">
        <span className="md:hidden">Joined </span>
        {joined(c.joinedAt)}
      </span>
    ),
  },
  {
    key: "orders",
    header: "Delivered orders",
    phone: "tag",
    className: "text-right",
    render: (c) => (
      <>
        {number(c.orders)}
        <span className="text-muted md:hidden"> {c.orders === 1 ? "order" : "orders"}</span>
      </>
    ),
  },
  {
    key: "spent",
    header: "Total spent",
    phone: "side",
    className: "text-right",
    render: (c) => <span className="text-[16px] font-extrabold">{money(c.spentPaise)}</span>,
  },
  {
    key: "active",
    header: "Status",
    phone: "tag",
    render: (c) => (
      // on a phone only what is out of the ordinary
      <span className={c.active ? "max-md:hidden" : ""}>
        <Badge tone={c.active ? "green" : "neutral"}>
          {c.active ? "Active" : isDeleted(c) ? "Deleted" : "Blocked"}
        </Badge>
      </span>
    ),
  },
];

/** Asks first: a blocked customer is signed out and cannot order until they are unblocked. */
function ConfirmStatus({ customer: c, onClose, onDone }) {
  const save = useAction(
    async () => api.put(`/v1/admin/users/${c.id}/status`, { active: !c.active }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  const who = c.name ?? c.email ?? "this customer";
  return (
    <Modal title={c.active ? "Block customer" : "Unblock customer"} onClose={onClose}>
      <p className="mb-5 text-sm text-muted">
        {c.active
          ? `${who} will be signed out and cannot order until you unblock them. Orders already placed go on.`
          : `${who} will be able to sign in and order again.`}
      </p>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={c.active ? "danger" : "primary"}
          loading={save.busy}
          onClick={() => save.run()}
        >
          {c.active ? "Block" : "Unblock"}
        </Button>
      </div>
    </Modal>
  );
}

/** The people who ordered (or signed up to order), newest accounts first as the auth system lists them. */
export default function Customers() {
  const qc = useQueryClient();
  const [changing, setChanging] = useState(null);
  const list = useInfiniteQuery({
    queryKey: ["customers"],
    queryFn: ({ pageParam }) =>
      api.get("/v1/admin/customers", { page: pageParam, perPage: PER_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage ?? undefined,
  });
  const rows = list.data?.pages.flatMap((p) => p.customers) ?? [];

  return (
    <>
      <PageHeader title="Customers" subtitle="Everyone who has signed up to order on DEat" />
      {list.isError ? <Notice>{errorMessage(list.error)}</Notice> : null}
      <Card>
        {list.isLoading ? (
          <p className="py-10 text-center text-sm text-muted">Loading…</p>
        ) : (
          <Table
            columns={[
              ...columns,
              {
                key: "actions",
                header: "",
                phone: "tag",
                className: "text-right max-md:ml-auto",
                render: (c) =>
                  isDeleted(c) ? null : (
                    <Button
                      variant={c.active ? "danger" : "secondary"}
                      className="max-md:!h-9"
                      onClick={() => setChanging(c)}
                    >
                      {c.active ? "Block" : "Unblock"}
                    </Button>
                  ),
              },
            ]}
            rows={rows}
            empty="No customers yet. They appear here as soon as someone signs up in the customer app."
            emptyIcon="users"
          />
        )}
        {list.hasNextPage ? (
          <div className="mt-4 flex justify-center">
            <Button
              variant="secondary"
              loading={list.isFetchingNextPage}
              onClick={() => list.fetchNextPage()}
            >
              Load more
            </Button>
          </div>
        ) : null}
      </Card>
      {changing ? (
        <ConfirmStatus
          customer={changing}
          onClose={() => setChanging(null)}
          onDone={() => qc.invalidateQueries({ queryKey: ["customers"] })}
        />
      ) : null}
    </>
  );
}
