import { createHash } from "node:crypto";
import { BUNDLED_TRANSLATIONS, EN_KEYS, EN_STRINGS, isValidTranslation } from "#shared";
import { Router } from "express";
import { z } from "zod";
import { AppError, badRequest, notFound } from "../../common/errors/app-error.js";
import { throwDbError } from "../../common/errors/db-error.js";
import { strictLimiter } from "../../common/middleware/rate-limit.js";
import { validate } from "../../common/middleware/validate.js";
import { recordAudit } from "../admin/audit.js";

const code = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, "Use a code like en or pt-BR");
const codeParams = z.strictObject({ code });
const name = z.string().trim().min(1).max(60);

const createLanguageBody = z.strictObject({
  code,
  name,
  nativeName: name,
  rtl: z.boolean().default(false),
});
const updateLanguageBody = z
  .strictObject({
    name: name.optional(),
    nativeName: name.optional(),
    rtl: z.boolean().optional(),
    isActive: z.boolean().optional(),
    isDefault: z.literal(true).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: "Nothing to update" });
const saveStringsBody = z.strictObject({
  // an empty string removes the override (the bundled/English text is used again)
  strings: z
    .record(z.string().min(1).max(120), z.string().max(500))
    .refine((s) => Object.keys(s).length >= 1 && Object.keys(s).length <= 500, {
      message: "Send between 1 and 500 strings",
    }),
});

const language = (l) => ({
  code: l.code,
  name: l.name,
  nativeName: l.native_name,
  rtl: l.is_rtl,
  isActive: l.is_active,
  isDefault: l.is_default,
});

const baseStrings = (c) => (c === "en" ? EN_STRINGS : (BUNDLED_TRANSLATIONS[c] ?? {}));

/**
 * Languages. English lives in code (`EN_STRINGS`), so the apps always work; other languages are the
 * bundled ones (Hindi) plus whatever the admin edits here. An admin can only translate keys that
 * exist in the English list, and a translation may not use placeholders English does not have.
 */
export function createI18nService({ admin }) {
  async function overrides(c) {
    const { data, error } = await admin
      .from("translations")
      .select("key, value")
      .eq("language_code", c);
    throwDbError(error);
    return Object.fromEntries(
      (data ?? []).filter((r) => EN_KEYS.includes(r.key)).map((r) => [r.key, r.value]),
    );
  }

  async function getLanguage(c, { activeOnly = false } = {}) {
    let request = admin
      .from("languages")
      .select("code, name, native_name, is_rtl, is_active, is_default")
      .eq("code", c);
    if (activeOnly) request = request.eq("is_active", true);
    const { data, error } = await request.maybeSingle();
    throwDbError(error);
    if (!data) throw notFound("Language not found");
    return data;
  }

  return {
    async publicLanguages() {
      const { data, error } = await admin
        .from("languages")
        .select("code, name, native_name, is_rtl, is_active, is_default")
        .eq("is_active", true)
        .order("is_default", { ascending: false })
        .order("name", { ascending: true });
      throwDbError(error);
      return (data ?? []).map(language);
    },

    /** The strings an app needs for one language (bundled text with the admin's edits on top). */
    async bundle(c) {
      const lang = await getLanguage(c, { activeOnly: true });
      const strings = { ...baseStrings(c), ...(await overrides(c)) };
      const version = createHash("sha1").update(JSON.stringify(strings)).digest("hex").slice(0, 12);
      return { ...language(lang), version, strings };
    },

    // ---- admin ----------------------------------------------------------------------------------
    async adminLanguages() {
      const { data, error } = await admin
        .from("languages")
        .select("code, name, native_name, is_rtl, is_active, is_default")
        .order("is_default", { ascending: false })
        .order("name", { ascending: true });
      throwDbError(error);
      const { data: rows, error: rowsError } = await admin
        .from("translations")
        .select("language_code, key");
      throwDbError(rowsError);
      return (data ?? []).map((l) => {
        const translated = new Set(Object.keys(baseStrings(l.code)));
        for (const r of rows ?? []) if (r.language_code === l.code) translated.add(r.key);
        return {
          ...language(l),
          translated: EN_KEYS.filter((k) => translated.has(k)).length,
          total: EN_KEYS.length,
        };
      });
    },

    async createLanguage(actorId, input) {
      await recordAudit(admin, {
        actorId,
        action: "i18n.language_create",
        targetType: "language",
        targetId: input.code,
      });
      const { error } = await admin.from("languages").insert({
        code: input.code,
        name: input.name,
        native_name: input.nativeName,
        is_rtl: input.rtl,
        is_active: false, // translators work first; the admin switches it on when it is ready
      });
      throwDbError(error);
    },

    async updateLanguage(actorId, c, patch) {
      const current = await getLanguage(c);
      if (patch.isActive === false && current.is_default) {
        throw new AppError(409, "default_language", "The default language must stay active.");
      }
      if (patch.isDefault && !(patch.isActive ?? current.is_active)) {
        throw new AppError(
          409,
          "language_inactive",
          "Activate the language before making it the default.",
        );
      }
      await recordAudit(admin, {
        actorId,
        action: "i18n.language_update",
        targetType: "language",
        targetId: c,
        metadata: patch,
      });

      if (patch.isDefault && !current.is_default) {
        // exactly one default exists (unique index): move it, and put it back if the move fails
        const { data: old } = await admin.from("languages").select("code").eq("is_default", true);
        const { error: clearError } = await admin
          .from("languages")
          .update({ is_default: false })
          .eq("is_default", true);
        throwDbError(clearError);
        const { error: setError } = await admin
          .from("languages")
          .update({ is_default: true })
          .eq("code", c);
        if (setError) {
          for (const row of old ?? []) {
            await admin.from("languages").update({ is_default: true }).eq("code", row.code);
          }
          throwDbError(setError);
        }
      }

      const columns = {};
      if (patch.name !== undefined) columns.name = patch.name;
      if (patch.nativeName !== undefined) columns.native_name = patch.nativeName;
      if (patch.rtl !== undefined) columns.is_rtl = patch.rtl;
      if (patch.isActive !== undefined) columns.is_active = patch.isActive;
      if (Object.keys(columns).length > 0) {
        const { error } = await admin.from("languages").update(columns).eq("code", c);
        throwDbError(error);
      }
    },

    async deleteLanguage(actorId, c) {
      const current = await getLanguage(c);
      if (c === "en" || current.is_default) {
        throw new AppError(
          409,
          "default_language",
          "English and the default language cannot be deleted.",
        );
      }
      await recordAudit(admin, {
        actorId,
        action: "i18n.language_delete",
        targetType: "language",
        targetId: c,
      });
      const { error } = await admin.from("languages").delete().eq("code", c);
      throwDbError(error);
    },

    /** Every translatable string with the English text and the current translation. */
    async adminStrings(c) {
      await getLanguage(c);
      const base = baseStrings(c);
      const edits = await overrides(c);
      return EN_KEYS.map((key) => ({
        key,
        english: EN_STRINGS[key],
        value: edits[key] ?? base[key] ?? null,
        edited: Object.hasOwn(edits, key),
      }));
    },

    async saveStrings(actorId, c, strings) {
      await getLanguage(c);
      const upserts = [];
      const removals = [];
      for (const [key, value] of Object.entries(strings)) {
        if (!Object.hasOwn(EN_STRINGS, key)) throw badRequest(`Unknown string: ${key}`);
        if (value.trim() === "") removals.push(key);
        else if (!isValidTranslation(key, value.trim())) {
          throw badRequest(
            `Invalid text for ${key} (keep the {{placeholders}} of the English text)`,
          );
        } else {
          upserts.push({ language_code: c, key, value: value.trim(), updated_by: actorId });
        }
      }
      await recordAudit(admin, {
        actorId,
        action: "i18n.strings_save",
        targetType: "language",
        targetId: c,
        metadata: { saved: upserts.length, removed: removals.length },
      });
      if (upserts.length > 0) {
        const { error } = await admin
          .from("translations")
          .upsert(upserts, { onConflict: "language_code,key" });
        throwDbError(error);
      }
      if (removals.length > 0) {
        const { error } = await admin
          .from("translations")
          .delete()
          .eq("language_code", c)
          .in("key", removals);
        throwDbError(error);
      }
      return { saved: upserts.length, removed: removals.length };
    },
  };
}

/**
 * Mounted at /v1/i18n WITHOUT authentication: the language list and strings are public and are
 * needed on the sign-in screen. They contain no user data, only UI text.
 */
export function createI18nRouter({ i18n }) {
  const router = Router();
  router.use(strictLimiter(600, 60_000));
  router.get("/languages", async (_req, res) => {
    res.set("Cache-Control", "public, max-age=300");
    res.json({ languages: await i18n.publicLanguages() });
  });
  router.get("/languages/:code", validate("params", codeParams), async (req, res) => {
    res.set("Cache-Control", "public, max-age=300");
    res.json(await i18n.bundle(req.params.code));
  });
  return router;
}

/** Mounted at /v1/admin/i18n behind requireSuperAdmin. */
export function createAdminI18nRouter({ i18n }) {
  const router = Router();
  router.get("/languages", async (_req, res) => {
    res.json({ languages: await i18n.adminLanguages() });
  });
  router.post("/languages", validate("body", createLanguageBody), async (req, res) => {
    await i18n.createLanguage(req.auth.id, req.body);
    res.status(201).json({ code: req.body.code });
  });
  router.patch(
    "/languages/:code",
    validate("params", codeParams),
    validate("body", updateLanguageBody),
    async (req, res) => {
      await i18n.updateLanguage(req.auth.id, req.params.code, req.body);
      res.status(204).end();
    },
  );
  router.delete("/languages/:code", validate("params", codeParams), async (req, res) => {
    await i18n.deleteLanguage(req.auth.id, req.params.code);
    res.status(204).end();
  });
  router.get("/languages/:code/strings", validate("params", codeParams), async (req, res) => {
    res.json({ strings: await i18n.adminStrings(req.params.code) });
  });
  router.put(
    "/languages/:code/strings",
    validate("params", codeParams),
    validate("body", saveStringsBody),
    async (req, res) => {
      res.json(await i18n.saveStrings(req.auth.id, req.params.code, req.body.strings));
    },
  );
  return router;
}
