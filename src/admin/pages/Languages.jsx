"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  QueryState,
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
      <label className="mb-3 flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={f.rtl}
          onChange={(e) => setF({ ...f, rtl: e.target.checked })}
        />
        Written right-to-left (Arabic, Urdu, Hebrew…)
      </label>
      <p className="mb-3 text-xs text-faint">
        The language starts switched off. Translate it first, then switch it on so customers can
        pick it.
      </p>
      <div className="flex justify-end gap-2">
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
      header: "String",
      render: (s) => <span className="font-mono text-xs text-muted">{s.key}</span>,
    },
    { key: "english", header: "English", render: (s) => s.english },
    {
      key: "value",
      header: language.name,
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
      <label className="mb-3 flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={onlyMissing}
          onChange={(e) => setOnlyMissing(e.target.checked)}
        />
        Show only strings without a translation
      </label>
      <QueryState query={strings}>
        <div className="max-h-[55vh] overflow-y-auto">
          <Table columns={columns} rows={rows} empty="Everything is translated" />
        </div>
      </QueryState>
      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="text-xs text-muted">{dirty.length} unsaved change(s)</span>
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
            {l.nativeName}
          </span>
          <div className="font-mono text-xs text-faint">{l.code}</div>
        </div>
      ),
    },
    {
      key: "progress",
      header: "Translated",
      render: (l) => `${l.translated} / ${l.total}`,
    },
    {
      key: "status",
      header: "Status",
      render: (l) => (
        <span className="flex flex-wrap gap-1">
          {l.isActive ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
          {l.isDefault ? <Badge tone="brand">Default</Badge> : null}
          {l.rtl ? <Badge>Right-to-left</Badge> : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (l) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setEditing(l)}>
            Translate
          </Button>
          {l.isDefault ? null : (
            <>
              <Button
                variant="secondary"
                onClick={() => change.run(l.code, { isActive: !l.isActive })}
              >
                {l.isActive ? "Turn off" : "Turn on"}
              </Button>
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
        actions={<Button onClick={() => setAdding(true)}>Add language</Button>}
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
