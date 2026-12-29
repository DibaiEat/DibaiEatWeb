"use client";

import { useState } from "react";
import {
  Button,
  Card,
  Choice,
  Field,
  Input,
  Notice,
  PageHeader,
  Textarea,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";

const AUDIENCES = [
  ["customers", "Customers"],
  ["vendors", "Restaurants"],
  ["drivers", "Riders"],
  ["all", "Everyone"],
];

/** The notification as it looks on a locked phone. */
const Preview = ({ title, body }) => (
  <div
    aria-hidden="true"
    className="mx-auto w-full max-w-[300px] rounded-[44px] border-[10px] border-[#1D1210] bg-[linear-gradient(165deg,#FFC21A,#F04423_55%,#7C0909)] px-3 pb-28 pt-3"
  >
    <span className="mx-auto block h-5 w-20 rounded-full bg-[#1D1210]" />
    <p className="mt-7 text-center text-5xl font-extrabold text-white">9:41</p>
    <div className="mt-7 flex gap-2.5 rounded-[20px] bg-white/95 p-3 text-[#1D1210] shadow-lg">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#D8201C] text-lg font-extrabold italic text-white">
        D
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <p className="flex justify-between gap-2">
          <b className="min-w-0 break-words">{title || "Your title"}</b>
          <span className="shrink-0 text-[11px] text-[#6B5B55]">now</span>
        </p>
        <p className="break-words">{body || "Your message is shown here."}</p>
      </div>
    </div>
  </div>
);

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
        subtitle="A notification to every phone in a group. Each one is recorded in the audit log."
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Write the message">
          {result ? (
            <Notice tone="green">
              Sent to {result.sent} of {result.targeted} devices
              {result.failed ? ` (${result.failed} failed)` : ""}
              {result.removed ? `, ${result.removed} inactive devices removed` : ""}.
            </Notice>
          ) : null}
          <Choice
            label="Send to"
            className="sm:grid-cols-4"
            value={f.audience}
            onChange={(audience) => {
              setConfirm(false); // a "yes" is for the group that was asked about
              setF({ ...f, audience });
            }}
            options={AUDIENCES.map(([value, label]) => ({ value, label }))}
          />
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
            <div className="flex flex-wrap items-center gap-2 rounded-[20px] bg-[#FFF3DC] p-4 text-[#5C3A00]">
              <span className="w-full text-[15px] font-bold">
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
        <Card title="How it looks">
          <Preview title={f.title.trim()} body={f.body.trim()} />
        </Card>
      </div>
    </>
  );
}
