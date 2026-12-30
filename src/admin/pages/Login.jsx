import { useEffect, useId, useState } from "react";
import { useSiteConfig } from "@/core/site-config";
import { useAuth } from "../state/auth.jsx";
import { Logo as Wordmark, RedWord } from "../components/brand.jsx";
import { Icon } from "../components/icons.jsx";
import { toast } from "@/native/toast";
import { Button, Input, Notice, errorMessage } from "../components/ui.jsx";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The right-hand side's background: the left panel's wavy edge is filled with the same colour. */
const PAGE_BG = "#FFF8EE";

const FEATURES = [
  { icon: "scooter", title: "Live orders", text: "Accept, prepare and send a rider" },
  { icon: "menu", title: "Menu & stock", text: "Dishes, prices, coupons and banners" },
  { icon: "chart", title: "Reports", text: "Sales, reviews and support chat" },
];

// Plain facts about the product (no made-up numbers).
const HIGHLIGHTS = [
  { icon: "store", title: "Every restaurant", text: "One login for all" },
  { icon: "box", title: "Live tracking", text: "Orders and riders" },
  { icon: "lock", title: "Secure", text: "Staff-only access" },
];

/** The food picture (public/login-hero.webp) with its glow, steam and little spark strokes. */
function HeroArt({ className }) {
  return (
    <div aria-hidden="true" className={className}>
      <div className="absolute -inset-[18%] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.65),rgba(255,255,255,0))]" />
      <svg viewBox="0 0 60 80" className="absolute -top-[17%] right-[14%] w-[20%] text-white">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <path d="M20 76c-16-18 14-28 0-46S28 12 24 4" strokeWidth="4" opacity="0.22" />
          <path d="M42 72c-12-14 12-22 0-36s4-16 2-24" strokeWidth="3" opacity="0.14" />
        </g>
      </svg>
      <svg viewBox="0 0 50 50" className="absolute -top-[7%] left-[3%] w-[15%] text-[#D8201C]">
        <path
          d="M18 42 4 38 M24 30 12 16 M37 26 34 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute -bottom-[2%] left-[6%] h-[7%] w-[88%] rounded-[50%] bg-black/45 blur-md" />
      <img src="/login-hero.webp" alt="" draggable="false" className="relative w-full" />
    </div>
  );
}

/** A labelled input with a leading icon and an optional control at the end (show password). */
function IconField({ label, icon, end, note, ...props }) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-[#1F1A17]">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center justify-center text-[#6B625C]">
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <Input
          id={id}
          {...props}
          className={`!h-[52px] !rounded-2xl !bg-white !text-[15px] pl-12 ${end ? "pr-12" : ""}`}
        />
        {end ? <span className="absolute inset-y-0 right-1.5 flex items-center">{end}</span> : null}
      </div>
      {note ? (
        <p role="status" className="mt-1.5 text-xs font-medium text-amber-700">
          {note}
        </p>
      ) : null}
    </div>
  );
}

const SubmitButton = ({ busy, children }) => (
  <Button
    type="submit"
    loading={busy}
    className="!h-[52px] w-full bg-brand-600 !text-[17px] !font-bold shadow-lg shadow-brand-600/30 hover:brightness-110"
  >
    {children}
  </Button>
);

const TextButton = ({ className = "", children, ...props }) => (
  <button
    type="button"
    className={`text-sm font-semibold text-brand-600 hover:underline ${className}`}
    {...props}
  >
    {children}
  </button>
);

function ModeTabs({ value, onChange }) {
  const tabs = [
    { value: "password", label: "Password", icon: "lock" },
    { value: "code", label: "Email code", icon: "mail" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Sign-in method"
      className="mb-6 grid grid-cols-2 rounded-full bg-[#FFF1DC] p-1"
    >
      {tabs.map((t) => {
        const active = value === t.value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`flex h-11 items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition ${
              active
                ? "bg-brand-600 text-white shadow-md shadow-brand-600/25"
                : "text-[#3D3530] hover:text-brand-700"
            }`}
          >
            <Icon name={t.icon} className="h-[18px] w-[18px]" />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Left panel: the yellow of the front page, with a wavy right edge and the food illustration. */
function BrandPanel() {
  return (
    <aside
      className="relative hidden overflow-hidden text-[#2A0F0A] lg:flex"
      style={{
        background:
          "radial-gradient(60% 55% at 72% 45%, #FFE48A 0%, rgba(255,228,138,0) 100%), linear-gradient(140deg, #FFD34D 0%, #FFC21A 55%, #FFA514 100%)",
      }}
    >
      <HeroArt className="pointer-events-none absolute right-[2.5vw] top-1/2 z-[5] hidden w-[calc(23vw-56px)] max-w-[430px] -translate-y-[44%] xl:block" />

      {/* the wavy edge: orange swooshes at the top and bottom, then the page colour on top */}
      <svg
        aria-hidden="true"
        viewBox="-160 0 360 919"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-y-0 right-0 h-full w-[38%]"
      >
        <defs>
          <linearGradient id="swoosh-top" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B80F12" />
            <stop offset="1" stopColor="#E8321C" />
          </linearGradient>
          <linearGradient id="swoosh-bottom" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#FF9A2E" />
            <stop offset="1" stopColor="#D8201C" />
          </linearGradient>
        </defs>
        <path d="M-12 0 C70 60 150 130 160 270 L175 200 C180 110 170 40 150 0 Z" fill="#FF9A2E" />
        <path d="M30 0 C95 65 150 140 158 262 C175 175 172 60 148 0 Z" fill="url(#swoosh-top)" />
        <path
          d="M-165 919 C-50 820 70 872 130 770 C165 710 130 650 150 590 C158 680 215 750 200 860 L180 919 Z"
          fill="#D8201C"
        />
        <path
          d="M-115 919 C-10 835 85 868 145 775 C165 742 168 700 163 668 C190 725 206 790 200 850 C198 885 192 905 184 919 Z"
          fill="url(#swoosh-bottom)"
        />
        <path
          d="M200 0 H148 C170 60 173 165 158 262 C140 385 128 440 140 540 C158 660 206 750 200 850 C198 885 192 905 184 919 H200 Z"
          fill={PAGE_BG}
        />
      </svg>

      <div className="relative z-10 flex w-full flex-col justify-between p-12 pr-32 xl:p-16 xl:pr-16 [@media(max-height:820px)]:!py-7">
        <div className="flex items-center gap-3">
          <Wordmark className="h-12" />
        </div>

        <div className="my-auto max-w-[30rem] py-8 xl:max-w-[min(30rem,27vw)] [@media(max-height:820px)]:!py-4">
          <h2 className="text-[clamp(2.5rem,3.35vw,3.625rem)] lean relative isolate font-extrabold leading-[1.12]">
            Your whole
            <br />
            food business,
            <br />
            on{" "}
            <span className="relative inline-block whitespace-nowrap text-[#C21414]">
              one screen.
              <svg
                aria-hidden="true"
                viewBox="0 0 200 12"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 -z-10 h-3 w-full"
              >
                <path
                  d="M4 9 C60 2 140 2 196 7"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h2>
          <p className="mt-6 text-lg font-medium leading-relaxed text-[#4A2A1C]">
            Run your restaurants, orders, delivery and team, all from a single, powerful dashboard.
          </p>

          <ul className="mt-8 space-y-3">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="flex items-center gap-4 rounded-full bg-white p-2.5 pr-6 shadow-[0_10px_24px_rgba(120,40,10,.14)] [@media(max-height:820px)]:!py-2"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                  <Icon name={f.icon} className="h-6 w-6" />
                </span>
                <span>
                  <span className="block text-lg font-bold leading-tight">{f.title}</span>
                  <span className="block text-sm text-[#5C524C]">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <ul className="hidden divide-x divide-[#2A0F0A]/15 whitespace-nowrap xl:flex [@media(max-height:820px)]:!hidden">
          {HIGHLIGHTS.map((h) => (
            <li key={h.title} className="flex items-center gap-2.5 px-4 first:pl-0">
              <Icon name={h.icon} className="h-6 w-6 shrink-0 text-[#A91217]" />
              <span>
                <span className="block text-sm font-bold leading-tight">{h.title}</span>
                <span className="block text-xs text-[#4A2A1C]">{h.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

export default function Login() {
  const { requestOtp, verifyOtp, signInWithPassword } = useAuth();
  const { passwordSignIn = true } = useSiteConfig();
  const codes = !passwordSignIn; // whether a code can be sent by email
  const [mode, setMode] = useState("password"); // password | code
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // The sign-in page is always light, whatever the OS theme. The rest of the admin keeps following it.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", "light");
    return () => {
      if (previous === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", previous);
    };
  }, []);

  const tooMany = (err) =>
    err.status === 429 ? "Too many attempts. Please wait and try again." : errorMessage(err);

  function switchMode(next) {
    setMode(next);
    setStep("email");
    setShowPassword(false);
    setCapsLock(false);
    setError(null);
  }

  async function withPassword(e) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL.test(value)) return setError("Enter a valid email address");
    if (!password) return setError("Enter your password");
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(value, password);
    } catch (err) {
      toast.error(tooMany(err));
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(e) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL.test(value)) return setError("Enter a valid email address");
    setBusy(true);
    setError(null);
    try {
      await requestOtp(value);
      setEmail(value);
      setStep("code");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    if (!/^\d{6,10}$/.test(code)) return setError("Enter the code from your email");
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(email, code);
    } catch (err) {
      toast.error(tooMany(err));
    } finally {
      setBusy(false);
    }
  }

  const emailField = (
    <IconField
      label="Email"
      icon="mail"
      type="email"
      autoComplete="username"
      autoFocus
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      placeholder="you@example.com"
    />
  );

  const codeStep = mode === "code" && step === "code";
  const subtitle =
    mode === "password"
      ? "Sign in to manage your restaurants and orders."
      : step === "email"
        ? "We will email you a one-time code."
        : `We sent a code to ${email}`;

  return (
    <div
      className="always-light grid min-h-screen text-ink lg:grid-cols-[1.15fr_1fr]"
      style={{ background: PAGE_BG }}
    >
      <BrandPanel />

      <main
        style={{ background: PAGE_BG }}
        className="relative -ml-px flex items-center justify-center overflow-hidden px-5 py-10 sm:px-10 [@media(max-height:820px)]:!py-4"
      >
        {/* soft background waves and line drawings (decoration only) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 919"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M800 170 C700 190 690 300 620 360 C560 415 620 520 800 470 Z"
            fill="#FBE3D5"
            opacity="0.55"
          />
          <path
            d="M800 315 C720 380 760 470 660 560 C590 625 660 720 800 690 Z"
            fill="#FADBC9"
            opacity="0.45"
          />
          <path
            d="M210 919 C330 800 420 905 540 850 C660 795 700 880 800 835 V919 Z"
            fill="#FBE0D0"
            opacity="0.7"
          />
        </svg>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-8 top-8 hidden h-24 w-24 rotate-12 text-brand-500/35 xl:block"
        >
          <Icon name="pizza" className="h-full w-full" />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-8 right-6 hidden h-28 w-28 -rotate-12 text-brand-500/30 xl:block"
        >
          <Icon name="burger" className="h-full w-full" />
        </span>

        <div className="relative w-full max-w-[460px] rounded-[32px] border border-white bg-white/95 p-7 shadow-[0_30px_80px_-30px_rgba(120,45,10,0.35)] backdrop-blur sm:p-10 [@media(max-height:820px)]:!py-6">
          <div className="mb-6 flex items-center gap-3 [@media(max-height:820px)]:!mb-4">
            <Wordmark className="h-11" />
            <span className="rounded-full bg-[#FFC21A] px-3 py-1 text-xs font-extrabold text-[#2A0F0A]">
              Admin
            </span>
          </div>
          <h1 className="lean relative isolate text-[36px] font-extrabold leading-tight text-[#2A0F0A]">
            {codeStep ? "Check your " : "Welcome "}
            <RedWord>{codeStep ? "email" : "back"}</RedWord>
          </h1>
          <p className="mb-7 mt-1.5 break-words text-[15px] text-[#5C524C] [@media(max-height:820px)]:!mb-4">
            {subtitle}
          </p>

          {codes ? <ModeTabs value={mode} onChange={switchMode} /> : null}

          <form
            noValidate
            onSubmit={mode === "password" ? withPassword : step === "email" ? sendCode : verify}
          >
            <Notice>{error}</Notice>

            {mode === "password" ? (
              <>
                {emailField}
                <IconField
                  label="Password"
                  icon="lock"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => setCapsLock(Boolean(e.getModifierState?.("CapsLock")))}
                  onKeyUp={(e) => setCapsLock(Boolean(e.getModifierState?.("CapsLock")))}
                  placeholder="Enter your password"
                  note={capsLock ? "Caps Lock is on" : null}
                  end={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="rounded-xl p-2.5 text-[#6B625C] hover:text-[#1F1A17]"
                    >
                      <Icon name={showPassword ? "eyeOff" : "eye"} className="h-5 w-5" />
                    </button>
                  }
                />
                <div className="-mt-1 mb-6 flex justify-end">
                  {codes ? (
                    <TextButton onClick={() => switchMode("code")}>Forgot password?</TextButton>
                  ) : (
                    <span className="text-sm text-[#5C524C]">
                      Forgot it? The DEat team can make you a new one.
                    </span>
                  )}
                </div>
                <SubmitButton busy={busy}>Sign in</SubmitButton>
              </>
            ) : step === "email" ? (
              <>
                {emailField}
                <div className="mt-6">
                  <SubmitButton busy={busy}>Send code</SubmitButton>
                </div>
              </>
            ) : (
              <>
                <IconField
                  label="Verification code"
                  icon="lock"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={10}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                />
                <div className="mt-6">
                  <SubmitButton busy={busy}>Verify</SubmitButton>
                </div>
                <div className="mt-4 text-center">
                  <TextButton
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError(null);
                    }}
                  >
                    Use a different email
                  </TextButton>
                </div>
              </>
            )}
          </form>

          <p className="mt-8 flex items-center justify-center gap-2 text-sm text-[#5C524C] [@media(max-height:820px)]:!mt-4">
            <Icon name="lock" className="h-4 w-4" />
            For authorised staff only
          </p>
        </div>
      </main>
    </div>
  );
}
