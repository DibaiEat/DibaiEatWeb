"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Empty,
  PageHeader,
  QueryState,
  Tabs,
  Textarea,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { dateTime } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const POLL_LIST_MS = 10_000;
const POLL_THREAD_MS = 4_000;

function Conversation({ userId, onChanged }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const key = ["support-thread", userId];
  const thread = useQuery({
    queryKey: key,
    queryFn: () => api.get(`/v1/admin/chat/threads/${userId}`, { limit: 100 }),
    refetchInterval: POLL_THREAD_MS,
  });

  const lastId = thread.data?.messages?.at(-1)?.id;
  // Opening a conversation (and every new message while it is open) counts as read.
  useEffect(() => {
    if (lastId === undefined) return;
    api
      .post(`/v1/admin/chat/threads/${userId}/read`, {})
      .then(onChanged)
      .catch(() => {});
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [lastId, userId, onChanged]);

  const send = useAction(
    async () => api.post(`/v1/admin/chat/threads/${userId}/messages`, { body: text.trim() }),
    {
      onDone: () => {
        setText("");
        qc.invalidateQueries({ queryKey: key });
        onChanged();
      },
      done: null, // the message shows up in the chat
    },
  );
  const setStatus = useAction(
    async (status) => api.patch(`/v1/admin/chat/threads/${userId}`, { status }),
    {
      onDone: () => {
        qc.invalidateQueries({ queryKey: key });
        onChanged();
      },
    },
  );

  return (
    <QueryState query={thread}>
      <div className="flex h-[60vh] flex-col">
        <div className="mb-2 flex items-center justify-between">
          <Badge tone={thread.data?.status === "open" ? "green" : "neutral"}>
            {thread.data?.status === "open" ? "Open" : "Closed"}
          </Badge>
          <Button
            variant="secondary"
            loading={setStatus.busy}
            onClick={() => setStatus.run(thread.data?.status === "open" ? "closed" : "open")}
          >
            {thread.data?.status === "open" ? "Close conversation" : "Reopen"}
          </Button>
        </div>

        <div
          className="flex-1 space-y-2 overflow-y-auto rounded-2xl border border-line bg-bg p-3"
          aria-live="polite"
        >
          {thread.data?.messages?.map((m) => (
            <div
              key={m.id}
              className={m.from === "team" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={
                  m.from === "team"
                    ? "max-w-[80%] rounded-2xl rounded-br-sm bg-brand-600 px-3 py-2 text-sm text-white"
                    : "max-w-[80%] rounded-2xl rounded-bl-sm border border-line bg-card px-3 py-2 text-sm text-ink"
                }
              >
                {/* plain text: React escapes it, so a customer cannot inject markup */}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p
                  className={
                    m.from === "team"
                      ? "mt-1 text-[10px] text-white/80"
                      : "mt-1 text-[10px] text-faint"
                  }
                >
                  {dateTime(m.createdAt)}
                </p>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div className="mt-2 flex items-end gap-2">
          <Textarea
            aria-label="Reply"
            value={text}
            maxLength={1000}
            placeholder="Write a reply…"
            onChange={(e) => setText(e.target.value)}
          />
          <Button loading={send.busy} disabled={!text.trim()} onClick={() => send.run()}>
            Send
          </Button>
        </div>
      </div>
    </QueryState>
  );
}

export default function Support() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("open");
  const [selected, setSelected] = useState(null);
  const list = useQuery({
    queryKey: ["support-threads", status],
    queryFn: () => api.get("/v1/admin/chat/threads", { status, limit: 50 }),
    refetchInterval: POLL_LIST_MS,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["support-threads"] });

  return (
    <>
      <PageHeader
        title="Support"
        subtitle="Conversations started by customers, drivers and restaurants"
        actions={
          <Tabs
            value={status}
            onChange={setStatus}
            options={[
              { value: "open", label: "Open" },
              { value: "closed", label: "Closed" },
            ]}
          />
        }
      />
      {/* On a phone or tablet: the list, or the picked conversation with a way back. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {selected ? (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="justify-self-start rounded-full border border-line bg-card px-4 py-2.5 text-sm font-semibold text-ink lg:hidden"
          >
            ← All conversations
          </button>
        ) : null}
        <div className={selected ? "max-lg:hidden" : ""}>
          <Card title="Conversations">
            <QueryState query={list}>
              {list.data?.threads?.length ? (
                <ul className="-mx-2">
                  {list.data.threads.map((t) => (
                    <li key={t.userId}>
                      <button
                        type="button"
                        onClick={() => setSelected(t)}
                        className={`block w-full rounded-2xl px-3 py-2.5 text-left hover:bg-bg ${
                          selected?.userId === t.userId ? "bg-bg" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink">
                            {t.name || t.email || "User"}
                          </span>
                          {t.unread ? <Badge tone="brand">New</Badge> : null}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {t.role.replace("_", " ")} · {t.email ?? t.phone ?? ""}
                        </div>
                        <div className="text-xs text-faint">
                          {dateTime(t.lastMessageAt)}
                          {t.awaitingReply ? " · waiting for a reply" : ""}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No {status} conversations</Empty>
              )}
            </QueryState>
          </Card>
        </div>

        <div className={selected ? "" : "max-lg:hidden"}>
          <Card
            title={selected ? selected.name || selected.email || "Conversation" : "Conversation"}
          >
            {selected ? (
              <Conversation key={selected.userId} userId={selected.userId} onChanged={refresh} />
            ) : (
              <Empty>Pick a conversation to read and answer it</Empty>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
