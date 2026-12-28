import { BUNDLED_TRANSLATIONS, createTranslator } from "@/shared/i18n/index";
import { formatLike, setFormatLanguage } from "@/core/format";
import { localStore } from "@/native/local-store";
import { create } from "zustand";

const STORAGE_KEY = "deat.language";
const CODE = /^[a-z]{2}(-[A-Z]{2})?$/;
const ENGLISH = { code: "en", name: "English", nativeName: "English", rtl: false, isDefault: true };
/** What can be chosen before (or without) an answer from the server: the text of these is in the app. */
const BUNDLED_LANGUAGES = [
  ENGLISH,
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", rtl: false, isDefault: false },
];

let publicRequest = null;

/** Call once at start-up with the app's API client (`client.publicRequest`). */
export function configureI18n({ publicRequest: request }) {
  publicRequest = request;
}

/** The translator of a language; dates and units (km, min) switch with it. */
function switchTo(code, bundle) {
  const t = createTranslator([bundle, BUNDLED_TRANSLATIONS[code]].filter(Boolean));
  setFormatLanguage(code, t);
  return t;
}

/**
 * Language state for the whole app.
 *
 * How text is found: the strings the server sent for the language (admin edits on top of the
 * bundled text) -> the text bundled in the app (works offline) -> English. Server text is only ever
 * rendered as plain text. The chosen language is remembered in the browser.
 */
export const useI18n = create((set, get) => ({
  code: "en",
  rtl: false,
  languages: BUNDLED_LANGUAGES,
  t: switchTo("en", null),

  /** Restores the saved language, then refreshes the list and the text from the server. */
  async init() {
    const saved = localStore.getItem(STORAGE_KEY);
    if (saved && CODE.test(saved)) {
      // instant, offline-safe text first; the server text replaces it a moment later
      set({ code: saved, t: switchTo(saved, null) });
      document.documentElement.lang = saved;
    }
    await get().refresh();
  },

  /** Language list + the current language's text from the server. Never throws (offline is fine). */
  async refresh() {
    if (!publicRequest) return;
    try {
      const { languages } = await publicRequest("/v1/i18n/languages");
      if (Array.isArray(languages) && languages.length > 0) set({ languages });
      const current = get().code;
      const known = (languages ?? []).some((l) => l.code === current);
      if (!known) {
        // saved language was switched off or deleted: use the server default
        const fallback = (languages ?? []).find((l) => l.isDefault) ?? ENGLISH;
        await get().setLanguage(fallback.code, { remember: false });
      } else {
        await get().setLanguage(current, { remember: false });
      }
    } catch {
      /* offline: bundled text keeps working */
    }
  },

  async setLanguage(code, { remember = true } = {}) {
    if (!CODE.test(code)) return;
    let bundle = null;
    let rtl = false;
    try {
      const res = publicRequest ? await publicRequest(`/v1/i18n/languages/${code}`) : null;
      if (res && typeof res.strings === "object" && res.strings) {
        bundle = res.strings;
        rtl = Boolean(res.rtl);
      }
    } catch {
      /* offline: use the bundled text */
    }
    if (!bundle) rtl = get().languages.find((l) => l.code === code)?.rtl ?? false;

    set({ code, rtl, t: switchTo(code, bundle) });
    if (remember) localStore.setItem(STORAGE_KEY, code);
    document.documentElement.lang = code;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
  },
}));

/** `const t = useT();  t("auth.sendCode")  /  t("auth.codeSentTo", { email })` */
export function useT() {
  const t = useI18n((s) => s.t);
  formatLike(t);
  return t;
}
