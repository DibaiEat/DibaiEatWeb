"use client";

import { useEffect, useRef } from "react";
import { useI18n, useT } from "@/core/i18n";
import { randomUUID } from "@/native/uuid";
import { toast } from "@/native";
import { errorText } from "@/customer/components/ui";
import { GOOGLE_CLIENT_ID } from "@/customer/lib/config";
import { useAuth } from "@/customer/state/auth";

const SCRIPT = "https://accounts.google.com/gsi/client";
let loading = null;
const loadGoogle = () =>
  (loading ??= new Promise((resolve, reject) => {
    const el = Object.assign(document.createElement("script"), { src: SCRIPT, async: true });
    el.onload = () => resolve(window.google.accounts.id);
    el.onerror = () => {
      loading = null;
      reject(new Error("Google sign-in could not be loaded"));
    };
    document.head.append(el);
  }));

/**
 * Google puts this in the token it signs, so it gets only the hash; our server gets the original,
 * hashes it and compares. A stolen token alone is then useless.
 */
async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Google's own sign-in button. It only gives this page an ID token; the SERVER checks it.
 * Only rendered when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set.
 */
export function GoogleButton() {
  const t = useT();
  const box = useRef(null);
  const language = useI18n((s) => s.code);
  const signIn = useAuth((s) => s.signInWithGoogle);

  useEffect(() => {
    let gone = false;
    const nonce = randomUUID();
    Promise.all([loadGoogle(), sha256(nonce)])
      .then(([google, hashedNonce]) => {
        if (gone) return;
        google.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashedNonce,
          callback: ({ credential }) =>
            signIn(credential, nonce).catch((e) =>
              toast.error(e?.code === "google_use_email" ? t("web.googleUseEmail") : errorText(e)),
            ),
        });
        google.renderButton(box.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          width: 300,
          locale: language,
        });
      })
      .catch((e) => !gone && toast.error(errorText(e)));
    return () => {
      gone = true;
    };
  }, [language, signIn, t]);

  return (
    <div className="mt-4">
      <div ref={box} className="flex min-h-[44px] justify-center" />
    </div>
  );
}
