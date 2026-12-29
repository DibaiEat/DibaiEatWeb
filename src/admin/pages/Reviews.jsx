"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Empty,
  PageHeader,
  QueryState,
  Tabs,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const FILTERS = {
  all: {},
  items: { type: "item" },
  drivers: { type: "driver" },
  hidden: { hidden: "true" },
};

function Stars({ value }) {
  return (
    <span aria-label={`${value} out of 5`} className="whitespace-nowrap text-lg leading-none">
      <span className="text-amber-500">{"★".repeat(value)}</span>
      <span className="text-line">{"★".repeat(5 - value)}</span>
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

  const reviews = list.data?.reviews ?? [];
  return (
    <>
      <PageHeader
        title="Reviews"
        subtitle="A hidden review is not shown to customers and does not count in the stars. What customers say about riders is private."
      />
      <div className="mb-4 flex md:mb-5">
        <Tabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "items", label: "Dishes" },
            { value: "drivers", label: "Riders" },
            { value: "hidden", label: "Hidden" },
          ]}
        />
      </div>
      <QueryState query={list}>
        {reviews.length === 0 ? (
          <Card>
            <Empty icon="star">
              {filter === "all"
                ? "No reviews yet. Customers can rate dishes and riders after a delivery."
                : "No reviews here."}
            </Empty>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-5 xl:grid-cols-3">
            {reviews.map((r) => {
              const rider = r.targetType === "driver";
              return (
                <li
                  key={r.id}
                  className={`flex flex-col rounded-[24px] border border-line p-4 md:p-5 ${r.hidden ? "border-dashed bg-bg" : "bg-card shadow-soft dark:shadow-none"}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <Stars value={r.rating} />
                    <span className="text-[13px] text-faint">{ago(r.createdAt)}</span>
                  </div>
                  <p className="mt-3 break-words font-extrabold leading-snug text-ink">
                    {rider ? (r.driver ?? "Rider") : (r.itemName ?? "Dish")}
                  </p>
                  <p className="text-[13px] text-muted">{rider ? "Rider" : r.restaurant}</p>
                  {/* a customer wrote this: shown as plain text (React escapes it) */}
                  {r.comment ? (
                    <p className="mt-2 whitespace-pre-wrap break-words text-[15px] text-ink">
                      {r.comment}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-faint">Only stars, no words.</p>
                  )}
                  <div className="mt-auto flex items-center gap-2.5 pt-4">
                    <Avatar name={r.reviewer ?? "Customer"} className="h-9 w-9" />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">
                      {r.reviewer ?? "Customer"}
                    </span>
                    {r.hidden ? <Badge>Hidden</Badge> : null}
                    <Button
                      variant="secondary"
                      disabled={toggle.busy}
                      onClick={() => toggle.run(r)}
                    >
                      {r.hidden ? "Show" : "Hide"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
    </>
  );
}
