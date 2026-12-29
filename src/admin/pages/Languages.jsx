"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Icon } from "../components/icons.jsx";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
  Switch,
  SwitchRow,
  Table,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { useAction } from "../lib/hooks.js";

function NewLanguage({ onClose, onDone }) {
  const [f, setF] = useState({ code: "", name: "", nativeName: "", rtl: false });
  const create = useAction(
    async () =>
      api.post("/v1/admin/i18n/languages", {
        code: f.code.trim(),
        name: f.name.trim(),
        nativeName: f.nativeName.trim(),
        rtl: f.rtl,
      }),
    {
      onDone: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal title="Add a language" onClose={onClose}>
      <Field label="Code" hint="Two letters, e.g. ta, bn, mr, or with a region: pt-BR">
        {(id) => (
          <Input
            id={id}
            value={f.code}
            maxLength={5}
            onChange={(e) => setF({ ...f, code: e.target.value })}
          />
        )}
      </Field>
      <Field label="Name in English">
        {(id) => (
          <Input id={id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        )}
      </Field>
      <Field label="Name in the language itself">
        {(id) => (
          <Input
            id={id}
            value={f.nativeName}
            onChange={(e) => setF({ ...f, nativeName: e.target.value })}
          />
        )}
      </Field>
      <SwitchRow
        className="mb-3"
        title="Written right to left"
        hint="Arabic, Urdu, Hebrew…"
        checked={f.rtl}
        onChange={(rtl) => setF({ ...f, rtl })}
      />
      <p className="mb-3 text-xs text-faint">
        The language starts switched off. Translate it first, then switch it on so customers can
        pick it.
      </p>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={create.busy} onClick={() => create.run()}>
          Add
        </Button>
      </div>
    </Modal>
  );
}

function Editor({ language, onClose, onSaved }) {
  const qc = useQueryClient();
  const [edits, setEdits] = useState({});
  const [onlyMissing, setOnlyMissing] = useState(false);
  const strings = useQuery({
    queryKey: ["i18n-strings", language.code],
    queryFn: () => api.get(`/v1/admin/i18n/languages/${language.code}/strings`),
  });

  const rows = useMemo(() => {
    const all = strings.data?.strings ?? [];
    // Based on what is SAVED, not on what is being typed: a row must not disappear mid-typing.
    return onlyMissing ? all.filter((s) => !s.value) : all;
  }, [strings.data, onlyMissing]);

  const dirty = Object.entries(edits).filter(([key, value]) => {
    const current = strings.data?.strings.find((s) => s.key === key)?.value ?? "";
    return value !== current;
  });

  const save = useAction(
    async () =>
      api.put(`/v1/admin/i18n/languages/${language.code}/strings`, {
        strings: Object.fromEntries(dirty),
      }),
    {
      onDone: () => {
        setEdits({});
        qc.invalidateQueries({ queryKey: ["i18n-strings", language.code] });
        onSaved();
      },
    },
  );

  const columns = [
    {
      key: "key",
      header: "Text",
      className: "md:max-w-[220px]",
      render: (s) => <span className="break-all font-mono text-xs text-muted">{s.key}</span>,
    },
    { key: "english", header: "English", phone: "foot", render: (s) => s.english },
    {
      key: "value",
      header: language.name,
      phone: "foot",
      className: "md:w-1/2",
      render: (s) => (
        <Input
          aria-label={`${language.name} translation of ${s.key}`}
          dir={language.rtl ? "rtl" : "ltr"}
          maxLength={500}
          value={edits[s.key] ?? s.value ?? ""}
          onChange={(e) => setEdits((x) => ({ ...x, [s.key]: e.target.value }))}
        />
      ),
    },
  ];

  return (
    <Modal title={`Translate: ${language.name}`} onClose={onClose} wide>
      <p className="mb-3 text-xs text-faint">
        Keep every {"{{placeholder}}"} exactly as in English; it is replaced with a name, number or
        time in the app. Clear a box to go back to the bundled text.
      </p>
      <SwitchRow
        className="mb-4"
        title="Only what is not translated yet"
        checked={onlyMissing}
        onChange={setOnlyMissing}
      />
      <QueryState query={strings}>
        <div className="mb-3 overflow-hidden rounded-[20px] border border-line p-4 md:p-6">
          <Table columns={columns} rows={rows} empty="Everything is translated" />
        </div>
      </QueryState>
      <div className="form-actions items-center">
        <span className="mr-auto text-sm text-muted">
          {dirty.length === 0 ? "Nothing to save" : `${dirty.length} not saved yet`}
        </span>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button loading={save.busy} disabled={dirty.length === 0} onClick={() => save.run()}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

export default function Languages() {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const list = useQuery({
    queryKey: ["i18n-languages"],
    queryFn: () => api.get("/v1/admin/i18n/languages"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["i18n-languages"] });
  const change = useAction(
    async (code, patch) => api.patch(`/v1/admin/i18n/languages/${code}`, patch),
    {
      onDone: refresh,
    },
  );
  const remove = useAction(async (code) => api.delete(`/v1/admin/i18n/languages/${code}`), {
    onDone: refresh,
  });

  const columns = [
    {
      key: "name",
      header: "Language",
      render: (l) => (
        <div>
          <span className="font-semibold">{l.name}</span>{" "}
          <span className="text-muted" dir={l.rtl ? "rtl" : "ltr"}>
            {l.nativeName === l.name ? null : l.nativeName}
          </span>
          <div className="text-xs text-faint">
            <span className="font-mono">{l.code}</span>
            {l.rtl ? " · right to left" : ""}
          </div>
        </div>
      ),
    },
    {
      key: "progress",
      header: "Translated",
      phone: "foot",
      render: (l) => {
        const part = l.total ? Math.min(100, Math.round((l.translated / l.total) * 100)) : 0;
        return (
          <div className="md:max-w-56">
            <p className="flex justify-between gap-3 text-[13px]">
              <b>{part}%</b>
              <span className="text-muted">
                {l.translated} of {l.total}
              </span>
            </p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg ring-1 ring-line">
              <div
                className={`h-full rounded-full ${part === 100 ? "bg-green-600" : "bg-brand-600"}`}
                style={{ width: `${part}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Customers can pick it",
      phone: "side",
      render: (l) =>
        l.isDefault ? (
          <Badge tone="green">Default</Badge>
        ) : (
          <Switch
            label={`${l.name} on`}
            checked={l.isActive}
            disabled={change.busy}
            onChange={(isActive) => change.run(l.code, { isActive })}
          />
        ),
    },
    {
      key: "actions",
      header: "",
      phone: "foot",
      className: "text-right",
      render: (l) => (
        <div className="flex flex-wrap gap-2 md:justify-end">
          <Button variant="secondary" onClick={() => setEditing(l)}>
            Translate
          </Button>
          {l.isDefault ? null : (
            <>
              {l.isActive ? (
                <Button variant="secondary" onClick={() => change.run(l.code, { isDefault: true })}>
                  Make default
                </Button>
              ) : null}
              <Button
                variant="danger"
                onClick={() =>
                  window.confirm(`Delete ${l.name} and its translations?`) && remove.run(l.code)
                }
              >
                Delete
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Languages"
        subtitle="Customers pick a language in the app. Anything not translated falls back to English."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Icon name="plus" className="h-4 w-4" /> Add language
          </Button>
        }
      />
      <Card>
        <QueryState query={list}>
          <Table columns={columns} rows={list.data?.languages} />
        </QueryState>
      </Card>
      {adding ? <NewLanguage onClose={() => setAdding(false)} onDone={refresh} /> : null}
      {editing ? (
        <Editor language={editing} onClose={() => setEditing(null)} onSaved={refresh} />
      ) : null}
    </>
  );
}
