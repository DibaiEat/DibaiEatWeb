import { pendingLogin } from "@/core/pending-login";
import { normalizePhone } from "@/core/phone";
import { safeNext } from "@/core/safe-next";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, Text, View, toast } from "@/native";
import { useI18n, useT } from "@/core/i18n";
import { Logo } from "@/core/logo";
import { AuthCard, AuthTitle, MailBadge, Marked } from "@/core/auth-split";
import { CODE_LENGTH, CodeField } from "@/core/code-field";
import { Button, TextField, errorText } from "@/core/ui";
import { Ionicons } from "@/native/icons";

const MOBILE = /^\+91[6-9]\d{9}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Leaves the sign-in pages as soon as somebody is signed in. */
export function useMoveOn(useAuth) {
  const { next } = useLocalSearchParams();
  const signedIn = useAuth((s) => s.status === "signedIn");
  useEffect(() => {
    if (signedIn) router.replace(safeNext(next));
  }, [signedIn, next]);
  return next ? { next: safeNext(next) } : {};
}

/** Two choices side by side. `options`: [id, label] pairs. */
export function TwoWaySwitch({ value, onChange, options }) {
  return (
    <View className="mb-5 flex-row rounded-2xl bg-ink-100 p-1">
      {options.map(([id, label]) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: value === id }}
          onPress={() => onChange(id)}
          className={`h-11 flex-1 items-center justify-center rounded-xl ${value === id ? "bg-white shadow-sm" : ""}`}
        >
          <Text
            className={`text-[15px] font-bold ${value === id ? "text-brand-700" : "text-ink-700"}`}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** What to tell somebody whose code could not be sent. */
const sendError = (t, e) => {
  if (e?.code === "sms_unavailable") return t("web.smsUnavailable");
  if (e?.code === "mail_unavailable") return t("auth.mailUnavailable");
  return e?.status === 429 ? t("auth.tooMany") : errorText(e);
};

/** Small "language" switch shown on the sign-in screen (only when more than one is available). */
export function LanguageSwitch({ languagePath = "/language" }) {
  const languages = useI18n((s) => s.languages);
  const code = useI18n((s) => s.code);
  if (!languagePath || languages.length < 2) return null;
  const current = languages.find((l) => l.code === code) ?? languages[0];
  return (
    <Pressable
      accessibilityRole="button"
      href={languagePath}
      className="mt-6 min-h-[46px] flex-row items-center gap-2 self-center rounded-full border-[1.5px] border-[#F6DACF] bg-white px-5 transition-colors hover:border-brand-500"
    >
      <Ionicons name="globe-outline" size={21} color="#2A0F0A" />
      <Text className="text-[15px] font-bold text-[#2A0F0A]">{current.nativeName}</Text>
      <Ionicons name="chevron-down" size={17} color="#2A0F0A" />
    </Pressable>
  );
}

/**
 * One-time-code sign-in screen shared by every app. With `phoneSignIn` people may use their mobile number.
 * @param {{ useAuth: Function, subtitle?: string, extra?: import("react").ReactNode,
 *           phoneSignIn?: boolean, verifyPath?: string, languagePath?: string }} props
 */
export function LoginScreen({
  useAuth,
  title = "DEat",
  subtitle,
  extra,
  phoneSignIn = false,
  verifyPath = "/verify",
  languagePath = "/language",
}) {
  const t = useT();
  const next = useMoveOn(useAuth);
  const requestOtp = useAuth((s) => s.requestOtp);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // The answer about SMS arrives a moment after the page: never swap a field somebody is typing in.
  const method = phoneSignIn ? (chosen ?? (email ? "email" : "phone")) : "email";
  const byPhone = method === "phone";

  async function submit() {
    const to = byPhone ? { phone: normalizePhone(phone) } : { email: email.trim().toLowerCase() };
    if (byPhone && !MOBILE.test(to.phone)) return setError(t("web.invalidMobile"));
    if (!byPhone && !EMAIL.test(to.email)) return setError(t("auth.invalidEmail"));
    setBusy(true);
    setError(null);
    try {
      await requestOtp(to);
      pendingLogin.set(to);
      router.push({ pathname: verifyPath, params: next });
    } catch (e) {
      toast.error(sendError(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard>
      <KeyboardAvoidingView>
        <View className="mb-6 items-center lg:mb-8">
          <Logo />
          <View className="mt-4 w-full lg:mt-6">
            <AuthTitle>{title}</AuthTitle>
          </View>
          {subtitle ? (
            <Text className="mt-2 text-center text-base text-ink-700 lg:text-[17px]">
              {subtitle}
            </Text>
          ) : null}
        </View>

        {phoneSignIn ? (
          <TwoWaySwitch
            value={method}
            options={[
              ["phone", t("web.mobile")],
              ["email", t("auth.email")],
            ]}
            onChange={(id) => {
              setChosen(id);
              setError(null);
            }}
          />
        ) : null}
        {byPhone ? (
          <TextField
            key="phone"
            icon="call-outline"
            label={t("web.mobileNumber")}
            value={phone}
            onChangeText={setPhone}
            placeholder="98765 43210"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={18}
            error={error}
            onSubmitEditing={submit}
          />
        ) : (
          <TextField
            key="email"
            icon="mail-outline"
            label={t("auth.email")}
            value={email}
            onChangeText={setEmail}
            placeholder={t("auth.emailPlaceholder")}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            textContentType="emailAddress"
            error={error}
            onSubmitEditing={submit}
          />
        )}
        <Button big icon="send" title={t("auth.sendCode")} onPress={submit} loading={busy} />
        {extra}
        <Text className="mt-4 text-center text-[13px] text-ink-500">
          {byPhone ? t("web.smsNote") : t("auth.otpNote")}
        </Text>
        <LanguageSwitch languagePath={languagePath} />
      </KeyboardAvoidingView>
    </AuthCard>
  );
}

/** Seconds before another code may be asked for. */
const RESEND_AFTER = 60;

/** Seconds left until `until` (a time in ms), counting down. */
function useSecondsLeft(until) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.min(RESEND_AFTER, Math.max(0, Math.ceil((until - now) / 1000)));
  const waiting = left > 0;
  useEffect(() => {
    setNow(Date.now());
    if (!waiting) return undefined;
    // read from the clock, so a tab that slept in the background is right again at once
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [until, waiting]);
  return left;
}

/** The small links under the button. */
function SmallAction({ icon, title, onPress, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={disabled ? undefined : onPress}
      className={`min-h-[46px] flex-row items-center justify-center gap-2 rounded-full px-4 transition-colors hover:bg-brand-50 ${disabled ? "opacity-50" : ""}`}
    >
      <Ionicons name={icon} size={20} color="#C90F14" />
      <Text className="text-[15px] font-bold text-[#C90F14]">{title}</Text>
    </Pressable>
  );
}

/** "Resend code in 45s" with a ring that empties. */
function ResendWait({ seconds }) {
  const t = useT();
  return (
    <View className="min-h-[46px] flex-row items-center justify-center gap-2 px-4">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 -rotate-90" fill="none">
        <circle cx="12" cy="12" r="9.5" stroke="#F9DAD0" strokeWidth="3.5" />
        <circle
          cx="12"
          cy="12"
          r="9.5"
          stroke="#C90F14"
          strokeWidth="3.5"
          strokeLinecap="round"
          pathLength={RESEND_AFTER}
          strokeDasharray={`${seconds} ${RESEND_AFTER}`}
          className="transition-[stroke-dasharray] duration-1000 ease-linear"
        />
      </svg>
      <Text className="text-[15px] font-semibold tabular-nums text-ink-500">
        {t("auth.resendIn", { seconds })}
      </Text>
    </View>
  );
}

/** One-time-code entry screen shared by every app. */
export function VerifyScreen({ useAuth }) {
  const t = useT();
  // undefined until this tab's memory has been read (there is none while the server draws the page)
  const [to, setTo] = useState(undefined);
  const next = useMoveOn(useAuth);
  const verifyOtp = useAuth((s) => s.verifyOtp);
  const requestOtp = useAuth((s) => s.requestOtp);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [wrong, setWrong] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const wait = useSecondsLeft(sentAt + RESEND_AFTER * 1000);
  const back = next.next;

  useEffect(() => {
    const pending = pendingLogin.get();
    setTo(pending);
    setSentAt(pendingLogin.sentAt());
    // Opened directly, or in another tab: there is no code to wait for.
    if (!pending) router.replace({ pathname: "/login", params: back ? { next: back } : {} });
  }, [back]);

  async function submit() {
    if (busy) return undefined;
    if (code.length !== CODE_LENGTH)
      return setError(t(to?.phone ? "web.enterSmsCode" : "auth.invalidCode"));
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(to, code);
      pendingLogin.clear();
      // useMoveOn now leaves this page.
    } catch (e) {
      setWrong(e?.status >= 400 && e.status < 500 && e.status !== 429);
      toast.error(e?.status === 429 ? t("auth.tooMany") : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function typeCode(value) {
    setCode(value);
    setError(null);
    setWrong(false);
  }

  async function resend() {
    setSending(true);
    try {
      await requestOtp(to);
      pendingLogin.set(to);
      setSentAt(Date.now());
      // the code before this one no longer works
      typeCode("");
      toast.success(t("auth.resent"), t("auth.codeSentTo", { email: to.phone ?? to.email }));
    } catch (e) {
      toast.error(sendError(t, e));
    } finally {
      setSending(false);
    }
  }

  if (!to) return <AuthCard badge={<MailBadge />} />;
  return (
    <AuthCard badge={<MailBadge />}>
      <View>
        <AuthTitle lean>
          {to.phone ? (
            <Marked text={t("web.checkSms")} word={t("web.checkSmsWord")} />
          ) : (
            <Marked text={t("auth.checkEmail")} word={t("auth.checkEmailWord")} />
          )}
        </AuthTitle>
        <Text className="mt-4 text-center text-base text-ink-700">{t("auth.codeSentLabel")}</Text>
        <View className="mb-6 mt-2.5 max-w-full flex-row items-center gap-2.5 self-center rounded-full bg-[#FFE1DC] px-5 py-2.5">
          <Ionicons name={to.phone ? "call" : "mail"} size={20} color="#D8201C" />
          <Text className="min-w-0 break-all text-base font-semibold text-[#2A0F0A]">
            {to.phone ?? to.email}
          </Text>
        </View>
        <CodeField
          label={t("auth.enterCode")}
          value={code}
          onChange={typeCode}
          onSubmit={submit}
          wrong={wrong || Boolean(error)}
          error={error}
        />
        <Button
          big
          icon="checkmark-circle"
          title={t("auth.verify")}
          onPress={submit}
          loading={busy}
        />
        <View className="mt-4 flex-row flex-wrap items-center justify-center gap-x-1">
          {wait > 0 ? (
            <ResendWait seconds={wait} />
          ) : (
            <SmallAction
              icon="refresh"
              title={t("auth.resend")}
              onPress={resend}
              disabled={sending}
            />
          )}
          <View className="hidden h-7 w-px bg-[#F3CFC4] md:flex" />
          <SmallAction
            icon={to.phone ? "call-outline" : "mail-outline"}
            title={t(to.phone ? "web.differentNumber" : "auth.differentEmail")}
            onPress={() => router.replace({ pathname: "/login", params: next })}
          />
        </View>
      </View>
    </AuthCard>
  );
}
