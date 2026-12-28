"use client";

import { useState } from "react";
import {
  Button,
  Card,
  Field,
  Input,
  Notice,
  PageHeader,
  Select,
  Textarea,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";

const AUDIENCES = [
  ["all", "Everyone (customers, restaurants, drivers)"],
  ["customers", "Customers"],
  ["vendors", "Restaurants (Partner app)"],
  ["drivers", "Delivery partners"],
];

export default function Broadcast() {
  const [f, setF] = useState({ title: "", body: "", audience: "customers" });
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(null);
  const send = useAction(
    async () =>
      api.post("/v1/admin/push/broadcast", {
        title: f.title.trim(),
        body: f.body.trim(),
        audience: f.audience,
      }),
    {
      onDone: (r) => {
        setResult(r);
        setConfirm(false);
      },
      done: null, // the page itself says how many got it
    },
  );
  const valid = f.title.trim() && f.body.trim();

  return (
    <>
      <PageHeader
        title="Push broadcast"
        subtitle="Send a notification to everyone in a group. Every broadcast is recorded in the audit log."
      />
      <Card className="max-w-xl">
        {result ? (
          <Notice tone="green">
            Sent to {result.sent} of {result.targeted} devices
            {result.failed ? ` (${result.failed} failed)` : ""}
            {result.removed ? `, ${result.removed} inactive devices removed` : ""}.
          </Notice>
        ) : null}
        <Field label="Send to">
          {(id) => (
            <Select
              id={id}
              value={f.audience}
              onChange={(e) => setF({ ...f, audience: e.target.value })}
            >
              {AUDIENCES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title" hint={`${f.title.length}/65`}>
          {(id) => (
            <Input
              id={id}
              maxLength={65}
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
            />
          )}
        </Field>
        <Field label="Message" hint={`${f.body.length}/240`}>
          {(id) => (
            <Textarea
              id={id}
              maxLength={240}
              value={f.body}
              onChange={(e) => setF({ ...f, body: e.target.value })}
            />
          )}
        </Field>
        <p className="mb-3 text-xs text-muted">
          Only devices that have signed in to an app with notifications allowed receive it.
        </p>
        {confirm ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-ink">
              Send now to “{AUDIENCES.find(([v]) => v === f.audience)[1]}”?
            </span>
            <Button loading={send.busy} onClick={() => send.run()}>
              Yes, send
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            disabled={!valid}
            onClick={() => {
              setResult(null);
              setConfirm(true);
            }}
          >
            Review and send
          </Button>
        )}
      </Card>
    </>
  );
}
