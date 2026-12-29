"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/icons.jsx";
import {
  Avatar,
  Badge,
  Button,
  Empty,
  PageHeader,
  QueryState,
  Tabs,
  Textarea,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, dateTime } from "../lib/format.js";
import { useAction } from "../lib/hooks.js";

const POLL_LIST_MS = 10_000;
const POLL_THREAD_MS = 4_000;

const ROLES = {
  customer: "Customer",
  driver: "Rider",
  vendor_owner: "Restaurant owner",
  store_manager: "Restaurant manager",
};
const roleOf = (t) => ROLES[t.role] ?? t.role.replaceAll("_", " ");
const nameOf = (t) => t.name || t.email || "No name yet";
const PANE = "rounded-[24px] border border-line bg-card shadow-soft dark:shadow-none";

function Conversation({ person, onBack, onChanged }) {
  const { userId } = person;
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const box = useRef(null);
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
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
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

  const isOpen = thread.data?.status === "open";
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line p-3 md:p-4">
        <button
          type="button"
          aria-label="All conversations"
          onClick={onBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-ink lg:hidden"
        >
          <Icon name="back" className="h-5 w-5" />
        </button>
        <Avatar name={nameOf(person)} className="h-11 w-11 max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <p className="break-words font-extrabold leading-snug text-ink">{nameOf(person)}</p>
          <p className="break-words text-[13px] leading-snug text-muted">
            {[roleOf(person), person.phone ?? person.email].filter(Boolean).join(" · ")}
          </p>
        </div>
        {thread.data ? (
          <Button
            variant="secondary"
            loading={setStatus.busy}
            onClick={() => setStatus.run(isOpen ? "closed" : "open")}
          >
            {isOpen ? (
              <>
                <Icon name="check" className="h-4 w-4" /> Solved
              </>
            ) : (
              "Reopen"
            )}
          </Button>
        ) : null}
      </header>
      <QueryState query={thread}>
        <div
          ref={box}
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-bg p-3 md:p-5"
          aria-live="polite"
        >
          {thread.data?.messages?.map((m) => {
            const ours = m.from === "team";
            return (
              <div key={m.id} className={`flex ${ours ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-[20px] px-4 py-2.5 text-[15px] md:max-w-[70%] ${
                    ours
                      ? "rounded-br-md bg-brand-600 text-white"
                      : "rounded-bl-md border border-line bg-card text-ink"
                  }`}
                >
                  {/* plain text: React escapes it, so a customer cannot inject markup */}
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-[11px] ${ours ? "text-white/85" : "text-faint"}`}>
                    {dateTime(m.createdAt)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex items-end gap-2 border-t border-line p-3 md:p-4">
          <Textarea
            aria-label="Reply"
            value={text}
            maxLength={1000}
            rows={1}
            placeholder="Write a reply…"
            className="!h-12 !rounded-[24px] !py-3 [field-sizing:content] focus:!h-auto focus:min-h-12 focus:max-h-36"
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            aria-label="Send"
            className="!h-12 !w-12 shrink-0 !px-0"
            loading={send.busy}
            disabled={!text.trim()}
            onClick={() => send.run()}
          >
            <Icon name="send" className="h-5 w-5" />
          </Button>
        </div>
      </QueryState>
    </div>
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

  const threads = list.data?.threads ?? [];
  return (
    <>
      {/* On a phone or tablet: the list, or the picked conversation with a way back. */}
      <div className={selected ? "max-lg:hidden" : ""}>
        <PageHeader
          title="Support chat"
          subtitle="Conversations started by customers, riders and restaurants"
          actions={
            <Tabs
              value={status}
              onChange={setStatus}
              options={[
                {
                  value: "open",
                  label: "Open",
                  count: status === "open" ? threads.filter((t) => t.awaitingReply).length : 0,
                },
                { value: "closed", label: "Solved" },
              ]}
            />
          }
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:h-[calc(100dvh-215px)] lg:min-h-[460px] lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className={`${PANE} overflow-y-auto p-2 ${selected ? "max-lg:hidden" : ""}`}>
          <QueryState query={list}>
            {threads.length ? (
              <ul className="space-y-1">
                {threads.map((t) => {
                  const on = selected?.userId === t.userId;
                  return (
                    <li key={t.userId}>
                      <button
                        type="button"
                        onClick={() => setSelected(t)}
                        className={`flex w-full items-center gap-3 rounded-[18px] p-3 text-left transition ${on ? "bg-brand-50 dark:bg-brand-700/20" : "hover:bg-bg"}`}
                      >
                        <Avatar name={nameOf(t)} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-extrabold text-ink">{nameOf(t)}</span>
                            <span className="shrink-0 text-xs text-faint">
                              {ago(t.lastMessageAt)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex min-h-6 items-center justify-between gap-2 text-[13px] text-muted">
                            {roleOf(t)}
                            {t.awaitingReply ? <Badge tone="brand">Reply</Badge> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty icon="chat">
                {status === "open"
                  ? "Nobody is waiting for an answer."
                  : "No solved conversations yet."}
              </Empty>
            )}
          </QueryState>
        </div>

        <div
          className={`${PANE} overflow-hidden ${selected ? "max-lg:h-[calc(100dvh-180px)] max-lg:min-h-[380px]" : "max-lg:hidden"}`}
        >
          {selected ? (
            <Conversation
              key={selected.userId}
              person={selected}
              onBack={() => setSelected(null)}
              onChanged={refresh}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Empty icon="chat">Pick a conversation to read and answer it.</Empty>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
