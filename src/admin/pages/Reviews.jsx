"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Button, Card, PageHeader, QueryState, Table, Tabs } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const FILTERS = {
  all: {},
  items: { type: "item" },
  drivers: { type: "driver" },
  hidden: { hidden: "true" },
};

function Stars({ value }) {
  return (
    <span aria-label={`${value} out of 5`} className="whitespace-nowrap">
      <span className="text-amber-500">{"★".repeat(value)}</span>
      <span className="text-faint">{"★".repeat(5 - value)}</span>
    </span>
  );
}

export default function Reviews() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("all");
  const list = useQuery({
    queryKey: ["reviews", filter],
    queryFn: () => api.get("/v1/admin/reviews", { ...FILTERS[filter], limit: 50 }),
  });
  const toggle = useAction(
    async (r) => api.patch(`/v1/admin/reviews/${r.id}`, { hidden: !r.hidden }),
    {
      onDone: () => qc.invalidateQueries({ queryKey: ["reviews"] }),
    },
  );

  const columns = [
    { key: "rating", header: "Rating", render: (r) => <Stars value={r.rating} /> },
    {
      key: "target",
      header: "About",
      render: (r) =>
        r.targetType === "driver" ? (
          <span>
            <Badge tone="brand">Driver</Badge> {r.driver ?? ""}
          </span>
        ) : (
          <span>
            {r.itemName ?? "Dish"}
            <div className="text-xs text-muted">{r.restaurant}</div>
          </span>
        ),
    },
    {
      key: "comment",
      header: "Comment",
      // a customer wrote this: shown as plain text (React escapes it)
      render: (r) => <span className="whitespace-pre-wrap break-words">{r.comment ?? "—"}</span>,
    },
    { key: "by", header: "By", render: (r) => r.reviewer ?? "—" },
    {
      key: "when",
      header: "Date",
      render: (r) => <span className="text-xs text-muted">{dateTime(r.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (r) => (
        <div className="flex items-center justify-end gap-2">
          {r.hidden ? <Badge>Hidden</Badge> : null}
          <Button variant="secondary" loading={toggle.busy} onClick={() => toggle.run(r)}>
            {r.hidden ? "Show" : "Hide"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Reviews"
        subtitle="Hide a review to take it out of the public list and the averages. Driver ratings are private."
        actions={
          <Tabs
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "items", label: "Dishes" },
              { value: "drivers", label: "Drivers" },
              { value: "hidden", label: "Hidden" },
            ]}
          />
        }
      />
      <Card>
        <QueryState query={list}>
          <Table
            columns={columns}
            rows={list.data?.reviews}
            empty="No reviews yet. Customers can rate dishes and drivers after a delivery."
            emptyIcon="star"
          />
        </QueryState>
      </Card>
    </>
  );
}
