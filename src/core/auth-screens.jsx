import { pendingLogin } from "@/core/pending-login";
import { normalizePhone } from "@/core/phone";
import { safeNext } from "@/core/safe-next";
import { router, useLocalSearchParams } from "@/native/router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, Text, View, toast } from "@/native";
import { useI18n, useT } from "@/core/i18n";
import { Logo } from "@/core/logo";
import { AuthCard, AuthTitle } from "@/core/auth-split";
import { Button, TextField, errorText } from "@/core/ui";
import { Ionicons } from "@/native/icons";

const MOBILE = /^\+91[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Leaves the sign-in pages as soon as somebody is signed in. */
function useMoveOn(useAuth) {
  const { next } = useLocalSearchParams();
  const signedIn = useAuth((s) => s.status === "signedIn");
  useEffect(() => {
    if (signedIn) router.replace(safeNext(next));
  }, [signedIn, next]);
  return next ? { next: safeNext(next) } : {};
}

/** Mobile number or email: shown only where codes can be sent by SMS. */
function MethodSwitch({ value, onChange }) {
  const t = useT();
  return (
    <View className="mb-5 flex-row rounded-2xl bg-ink-100 p-1">
      {[
        ["phone", t("web.mobile")],
        ["email", t("auth.email")],
      ].map(([id, label]) => (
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
function LanguageSwitch({ languagePath }) {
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
          <MethodSwitch
            value={method}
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
  const [resent, setResent] = useState(false);
  const back = next.next;

  useEffect(() => {
    const pending = pendingLogin.get();
    setTo(pending);
    // Opened directly, or in another tab: there is no code to wait for.
    if (!pending) router.replace({ pathname: "/login", params: back ? { next: back } : {} });
  }, [back]);

  async function submit() {
    if (!/^\d{6,10}$/.test(code))
      return setError(t(to?.phone ? "web.enterSmsCode" : "auth.invalidCode"));
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(to, code);
      pendingLogin.clear();
      // useMoveOn now leaves this page.
    } catch (e) {
      toast.error(e?.status === 429 ? t("auth.tooMany") : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      await requestOtp(to);
      setResent(true);
      toast.success(t("auth.resent"), t("auth.codeSentTo", { email: to.phone ?? to.email }));
    } catch (e) {
      toast.error(sendError(t, e));
    }
  }

  if (!to) return <AuthCard />;
  return (
    <AuthCard>
      <View>
        <AuthTitle>{to.phone ? t("web.checkSms") : t("auth.checkEmail")}</AuthTitle>
        <Text className="mb-7 mt-3 break-words text-center text-base text-ink-700">
          {t("auth.codeSentTo", { email: to.phone ?? to.email })}
        </Text>
        <TextField
          icon="keypad-outline"
          label={t("auth.code")}
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, ""))}
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={10}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          error={error}
          onSubmitEditing={submit}
        />
        <Button big title={t("auth.verify")} onPress={submit} loading={busy} />
        <View className="mt-3">
          <Button
            title={resent ? t("auth.resent") : t("auth.resend")}
            variant="ghost"
            onPress={resend}
            disabled={resent}
          />
          <Button
            title={t(to.phone ? "web.differentNumber" : "auth.differentEmail")}
            variant="ghost"
            onPress={() => router.replace({ pathname: "/login", params: next })}
          />
        </View>
      </View>
    </AuthCard>
  );
}
