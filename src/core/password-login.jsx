import { useState } from "react";
import { useT } from "@/core/i18n";
import { AuthCard, AuthTitle } from "@/core/auth-split";
import { EMAIL, LanguageSwitch, TwoWaySwitch, useMoveOn } from "@/core/auth-screens";
import { Logo } from "@/core/logo";
import { Button, TextField, errorText } from "@/core/ui";
import { KeyboardAvoidingView, Pressable, Text, View, toast } from "@/native";
import { Ionicons } from "@/native/icons";

const SHORTEST = 8;
const LONGEST = 72; // bytes; the server says the same

/**
 * Sign in with an email and a password: no mail is needed for it. `mayJoin`: people can open an account
 * themselves. `note`: what to say below the sign-in button.
 */
export function PasswordLogin({ useAuth, title, subtitle, note, mayJoin = false, extra }) {
  const t = useT();
  useMoveOn(useAuth);
  const signIn = useAuth((s) => s.signInWithPassword);
  const signUp = useAuth((s) => s.signUp);
  const [mode, setMode] = useState("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const isNew = mode === "signUp";

  function check(address) {
    if (!EMAIL.test(address)) return { email: t("auth.invalidEmail") };
    if (!password) return { password: t("auth.passwordNeeded") };
    if (!isNew) return null;
    if (password.length < SHORTEST) return { password: t("auth.passwordShort") };
    if (new TextEncoder().encode(password).length > LONGEST)
      return { password: t("auth.passwordLong") };
    return null;
  }

  async function submit() {
    if (busy) return;
    const address = email.trim().toLowerCase();
    const wrong = check(address);
    setErrors(wrong ?? {});
    if (wrong) return;
    setBusy(true);
    try {
      await (isNew ? signUp : signIn)(address, password);
      // useMoveOn now leaves this page.
    } catch (e) {
      if (e?.code === "email_taken") {
        setMode("signIn");
        setErrors({ email: t("auth.emailTaken") });
      } else if (e?.code === "weak_password") setErrors({ password: t("auth.passwordEasy") });
      else if (e?.status === 401) setErrors({ password: t("auth.wrongPassword") });
      else toast.error(e?.status === 429 ? t("auth.tooMany") : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard>
      <KeyboardAvoidingView>
        <View className="mb-6 items-center">
          <Logo />
          <View className="mt-4 w-full lg:mt-6">
            <AuthTitle>{title}</AuthTitle>
          </View>
          <Text className="mt-2 text-center text-base text-ink-700 lg:text-[17px]">{subtitle}</Text>
        </View>
        {mayJoin ? (
          <TwoWaySwitch
            value={mode}
            options={[
              ["signIn", t("auth.signIn")],
              ["signUp", t("auth.createAccount")],
            ]}
            onChange={(id) => {
              setMode(id);
              setErrors({});
            }}
          />
        ) : null}
        <TextField
          icon="mail-outline"
          label={t("auth.email")}
          accessibilityLabel={t("auth.email")}
          value={email}
          onChangeText={setEmail}
          placeholder={t("auth.emailPlaceholder")}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          error={errors.email}
          onSubmitEditing={submit}
        />
        <TextField
          key={mode}
          icon="lock-closed-outline"
          label={t("auth.password")}
          accessibilityLabel={t("auth.password")}
          value={password}
          onChangeText={setPassword}
          placeholder={t(isNew ? "auth.newPasswordPlaceholder" : "auth.passwordPlaceholder")}
          secureTextEntry={!shown}
          autoCapitalize="none"
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCorrect={false}
          maxLength={200}
          error={errors.password}
          onSubmitEditing={submit}
          end={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(shown ? "auth.hidePassword" : "auth.showPassword")}
              onPress={() => setShown((v) => !v)}
              className="h-11 w-11 items-center justify-center rounded-full hover:bg-brand-50"
            >
              <Ionicons
                name={shown ? "eye-off-outline" : "eye-outline"}
                size={22}
                color="#2A0F0A"
              />
            </Pressable>
          }
        />
        <Button
          big
          icon={isNew ? "person-add" : "log-in"}
          title={t(isNew ? "auth.createAccount" : "auth.signIn")}
          onPress={submit}
          loading={busy}
        />
        {extra}
        <Text className="mt-4 text-center text-[13px] text-ink-500">
          {isNew ? t("auth.keepPassword") : note}
        </Text>
        <LanguageSwitch />
      </KeyboardAvoidingView>
    </AuthCard>
  );
}
