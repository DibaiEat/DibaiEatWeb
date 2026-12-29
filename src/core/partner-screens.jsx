import { normalizePhone } from "@/core/phone";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "@/native/router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  toast,
} from "@/native";
import { dateLocale, formatDateTime } from "@/core/format";
import { useT } from "@/core/i18n";
import { BRAND, BigButton, MenuRow, PageHeader, Panel } from "@/core/partner-ui";
import { Stand } from "@/core/stand";
import { EmptyState, ErrorState, Loading, Screen, TextField, errorText } from "@/core/ui";

/**
 * Screens that are the same in the vendor and the delivery app. Each takes the app's own `api`
 * (the authenticated client), so what they show is always limited to the signed-in user.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE = /^\+[1-9]\d{6,14}$/;
const CHAT_POLL_MS = 4_000;
const INBOX_POLL_MS = 30_000;
/** Read by the DEat team, so always in English. */
const CLOSE_REQUEST = "Please close my account and delete my details.";

const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
const clock = (iso) =>
  new Date(iso).toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" });
const day = (iso) =>
  new Date(iso).toLocaleDateString(dateLocale(), { day: "numeric", month: "long" });

/** Beside the main part of a page on a big screen: a picture, a title and a few words. */
function Aside({ art, title, text, children }) {
  return (
    <Panel className="hidden !p-6 xl:!sticky xl:top-4 xl:!flex">
      <Stand art={art} className="mx-auto mb-5 w-[230px]" />
      <h2 className="lean text-[21px] font-extrabold leading-tight text-[#2A0F0A]">{title}</h2>
      {text ? <p className="mt-1.5 text-[14px] leading-snug text-ink-700">{text}</p> : null}
      {children}
    </Panel>
  );
}
const BESIDE = "xl:grid xl:grid-cols-[1.9fr_1fr] xl:items-start xl:gap-5";

const useInbox = (api, options) =>
  useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get("/v1/notifications"),
    ...options,
  });

/** The bell in a home header, with a dot while something is unread. */
export function BellButton({ api }) {
  const t = useT();
  const inbox = useInbox(api, { refetchInterval: INBOX_POLL_MS });
  const unread = inbox.data?.unreadCount ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unread > 0 ? t("partner.notificationsUnread", { unread }) : t("profile.notifications")
      }
      href="/notifications"
      className="h-11 w-11 items-center justify-center rounded-full bg-brand-50 active:opacity-70"
    >
      <Ionicons name="notifications-outline" size={22} color={BRAND} />
      {unread > 0 ? (
        <View className="absolute -right-0.5 -top-0.5 h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-brand-600 px-1">
          <Text className="text-[10px] font-extrabold text-white">
            {unread > 9 ? "9+" : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The inbox. `onOpenOrder(orderId)` opens an order; chat replies open the support screen.
 * `hint`: the key of a line about how this panel tells you about new work.
 */
export function NotificationsScreen({ api, onOpenOrder, hint }) {
  const t = useT();
  const queryClient = useQueryClient();
  const inbox = useInbox(api);
  const read = useMutation({
    mutationFn: (body) => api.post("/v1/notifications/read", body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  function open(n) {
    if (!n.read) read.mutate({ ids: [n.id] });
    if (n.data?.chat) router.push("/support");
    else if (typeof n.data?.orderId === "string" && UUID.test(n.data.orderId))
      onOpenOrder(n.data.orderId);
  }

  const all = inbox.data?.notifications ?? [];
  const unread = inbox.data?.unreadCount ?? 0;
  const groups = [
    { label: t("partner.today"), list: all.filter((n) => isToday(n.createdAt)) },
    { label: t("partner.earlier"), list: all.filter((n) => !isToday(n.createdAt)) },
  ].filter((g) => g.list.length > 0);

  return (
    <Screen wide>
      <PageHeader
        title={t("notifications.title")}
        right={
          unread > 0 ? (
            <Pressable
              accessibilityRole="button"
              disabled={read.isPending}
              onPress={() => read.mutate({ all: true })}
              hitSlop={8}
              accessibilityLabel={t("notifications.markAll")}
              className="min-h-[44px] min-w-[44px] flex-row items-center justify-center rounded-full border border-brand-100 bg-white hover:bg-brand-50 min-[380px]:px-4 active:opacity-60"
            >
              <Ionicons name="checkmark-done-outline" size={18} color={BRAND} />
              <Text className="ml-1.5 !hidden text-[13px] font-extrabold text-brand-600 min-[380px]:!block">
                {t("notifications.markAll")}
              </Text>
            </Pressable>
          ) : null
        }
      />
      {inbox.isLoading ? (
        <Loading />
      ) : inbox.isError ? (
        <ErrorState error={inbox.error} onRetry={inbox.refetch} />
      ) : all.length === 0 ? (
        <Panel className="mb-6 flex-1 justify-center">
          <EmptyState
            art="bell"
            title={t("notifications.empty")}
            message={hint ? t(hint) : undefined}
          />
        </Panel>
      ) : (
        <div className={`pb-6 ${BESIDE}`}>
          <div className="flex min-w-0 flex-col gap-5">
            {groups.map((g) => (
              <section key={g.label}>
                <h2 className="lean mb-2.5 text-[18px] font-extrabold text-[#2A0F0A] lg:text-[21px]">
                  {g.label}
                </h2>
                <ul className="flex flex-col gap-2.5">
                  {g.list.map((n) => (
                    <li key={n.id} className="flex flex-col">
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => open(n)}
                        className={`flex-row items-start rounded-[20px] border p-3.5 hover:border-brand-300 active:opacity-80 lg:p-4 ${
                          n.read ? "border-ink-100 bg-white" : "border-[#F6CDBF] bg-[#FFF5F1]"
                        }`}
                      >
                        <View
                          className={`mr-3.5 h-11 w-11 items-center justify-center rounded-xl ${n.data?.chat ? "bg-[#FFF3DC]" : n.read ? "bg-brand-50" : "bg-white"}`}
                        >
                          <Ionicons
                            name={n.data?.chat ? "chatbubble-ellipses-outline" : "receipt-outline"}
                            size={22}
                            color={BRAND}
                          />
                        </View>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <p
                              className={`min-w-0 break-words text-[15px] leading-snug text-ink-900 lg:text-[16px] ${n.read ? "font-bold" : "font-extrabold"}`}
                            >
                              {n.title}
                            </p>
                            <p className="flex shrink-0 items-center gap-2 text-[12px] text-ink-500">
                              {isToday(n.createdAt)
                                ? clock(n.createdAt)
                                : formatDateTime(n.createdAt)}
                              {n.read ? null : (
                                <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />
                              )}
                            </p>
                          </div>
                          <p className="mt-0.5 break-words text-[14px] leading-snug text-ink-700">
                            {n.body}
                          </p>
                        </div>
                      </Pressable>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Aside
            art="bell"
            title={unread > 0 ? t("partner.unreadCount", { count: unread }) : t("partner.allRead")}
            text={hint ? t(hint) : null}
          />
        </div>
      )}
    </Screen>
  );
}

/**
 * Chat with the DEat team. The server decides who sent a message; polled only while in front.
 * `topics`: keys of things people often ask about; one that is tapped starts the message.
 */
export function SupportScreen({ api, topics = [] }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(true);
  const list = useRef(null);
  const box = useRef(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const chat = useQuery({
    queryKey: ["chat"],
    queryFn: () => api.get("/v1/chat"),
    refetchInterval: focused ? CHAT_POLL_MS : false,
  });
  const messages = chat.data?.messages ?? [];
  const lastId = messages.at(-1)?.id;
  const unread = chat.data?.thread?.unread;

  useEffect(() => {
    if (unread) api.post("/v1/chat/read", {}).catch(() => {});
  }, [api, unread, lastId]);

  const send = useMutation({
    mutationFn: (body) => api.post("/v1/chat", { body }),
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["chat"] });
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const canSend = text.trim().length > 0 && !send.isPending;

  const about = topics.map((key) => (
    <button
      key={key}
      type="button"
      onClick={() => {
        // Another topic takes the place of the first one; what was written after it stays.
        const now = topics.map((k) => `${t(k)}: `).find((start) => text.startsWith(start)) ?? "";
        setText(`${t(key)}: ${text.slice(now.length)}`.slice(0, 1000));
        box.current?.focus();
      }}
      className="min-h-[44px] rounded-full border border-[#F6CDBF] bg-white px-4 py-2 text-left text-[14px] font-bold leading-snug text-ink-900 hover:border-brand-500 hover:bg-brand-50"
    >
      {t(key)}
    </button>
  ));

  return (
    <Screen wide>
      <PageHeader title={t("support.title")} />
      {chat.isLoading ? (
        <Loading />
      ) : chat.isError ? (
        <ErrorState error={chat.error} onRetry={chat.refetch} />
      ) : (
        <div className="flex flex-1 flex-col pb-3 md:pb-0 xl:grid xl:grid-cols-[1.9fr_1fr] xl:items-stretch xl:gap-5">
          <Panel className="flex-1 !p-0">
            <div className="flex items-center gap-3 border-b border-ink-100 px-4 py-3 lg:px-6 lg:py-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50">
                <Ionicons name="headset-outline" size={24} color={BRAND} />
              </span>
              <div className="min-w-0">
                <p className="text-[16px] font-extrabold text-ink-900">{t("support.team")}</p>
                <p className="text-[13px] leading-snug text-ink-500">{t("partner.chatHint")}</p>
              </div>
            </div>
            <KeyboardAvoidingView className="flex-1" behavior="padding">
              <ScrollView
                ref={list}
                onContentSizeChange={() =>
                  messages.length > 0 && list.current?.scrollToEnd?.({ animated: false })
                }
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: 12 }}
              >
                {messages.length === 0 ? (
                  <div className="m-auto flex w-full flex-col items-center px-4 py-6">
                    <Stand art="chat" className="mb-5 w-[190px] xl:hidden" />
                    <p className="lean text-center text-[21px] font-extrabold text-[#2A0F0A]">
                      {t(topics.length ? "partner.chatStart" : "support.title")}
                    </p>
                    {topics.length ? (
                      <div className="mt-4 flex flex-wrap justify-center gap-2.5">{about}</div>
                    ) : (
                      <p className="mt-1 text-center text-ink-700">{t("support.empty")}</p>
                    )}
                  </div>
                ) : (
                  <ul className="mt-auto flex flex-col gap-2.5 px-4 lg:px-6">
                    {messages.map((m, i) => {
                      const mine = m.from === "me";
                      const before = messages[i - 1];
                      const newDay =
                        !before ||
                        new Date(before.createdAt).toDateString() !==
                          new Date(m.createdAt).toDateString();
                      return (
                        <li key={m.id} className="flex flex-col">
                          {newDay ? (
                            <span className="mx-auto my-2 rounded-full bg-[#FFF3DC] px-3 py-1 text-[12px] font-bold text-ink-700">
                              {isToday(m.createdAt) ? t("partner.today") : day(m.createdAt)}
                            </span>
                          ) : null}
                          <div
                            className={`max-w-[86%] rounded-[20px] px-4 py-2.5 lg:max-w-[70%] ${
                              mine
                                ? "self-end rounded-br-md bg-brand-600 text-white"
                                : "self-start rounded-bl-md bg-[#FFF3DC] text-ink-900"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
                              {m.body}
                            </p>
                            <p
                              className={`mt-1 text-[11px] ${mine ? "text-right text-white/85" : "text-ink-500"}`}
                            >
                              {mine ? t("support.you") : t("support.team")} · {clock(m.createdAt)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </ScrollView>
              <div className="sticky bottom-0 z-10 flex items-end gap-2.5 rounded-b-[20px] border-t border-ink-100 bg-white p-3 lg:px-6 lg:py-4">
                <TextInput
                  ref={box}
                  value={text}
                  onChangeText={setText}
                  placeholder={t("support.placeholder")}
                  placeholderTextColor="#8A8A94"
                  accessibilityLabel={t("support.placeholder")}
                  maxLength={1000}
                  multiline
                  className="max-h-28 min-h-[48px] flex-1 rounded-3xl border border-ink-100 bg-[#FFF8EE] px-4 py-3 text-ink-900"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("common.send")}
                  disabled={!canSend}
                  onPress={() => send.mutate(text.trim())}
                  className={`h-12 min-w-[48px] flex-row items-center justify-center rounded-full bg-brand-600 lg:px-6 ${canSend ? "active:opacity-80" : "opacity-50"}`}
                >
                  <Ionicons name="send" size={20} color="#fff" />
                  <Text className="ml-2 !hidden font-extrabold text-white lg:!block">
                    {t("common.send")}
                  </Text>
                </Pressable>
              </div>
            </KeyboardAvoidingView>
          </Panel>
          <div className="hidden xl:block">
            <Aside art="support" title={t("support.team")} text={t("support.empty")}>
              {messages.length > 0 && topics.length ? (
                <>
                  <p className="mb-2.5 mt-5 text-[14px] font-extrabold text-ink-900">
                    {t("partner.chatStart")}
                  </p>
                  <div className="flex flex-col gap-2">{about}</div>
                </>
              ) : null}
            </Aside>
          </div>
        </div>
      )}
    </Screen>
  );
}

/** The signed-in person's own name and phone number. */
export function PersonalDetailsScreen({ api }) {
  const t = useT();
  const me = useQuery({ queryKey: ["profile"], queryFn: () => api.get("/v1/me") });
  return (
    <Screen wide>
      <PageHeader title={t("partner.personalDetails")} />
      {me.isLoading ? (
        <Loading />
      ) : me.isError ? (
        <ErrorState error={me.error} onRetry={me.refetch} />
      ) : (
        <PersonalForm api={api} email={me.data.email} profile={me.data.profile} />
      )}
    </Screen>
  );
}

function PersonalForm({ api, email, profile }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile?.fullName ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [error, setError] = useState(null);

  const save = useMutation({
    mutationFn: (body) => api.patch("/v1/me", body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success(t("web.savedToast"));
      router.back();
    },
    onError: (e) => toast.error(errorText(e)),
  });

  function submit() {
    const number = normalizePhone(phone);
    if (name.trim().length < 2) return setError(t("partner.enterYourFullName"));
    if (number && !PHONE.test(number)) return setError(t("profile.phoneFormat"));
    setError(null);
    save.mutate({ fullName: name.trim(), phone: number || null });
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 24 }}
    >
      <div className="lg:grid lg:grid-cols-[1fr_1.7fr] lg:items-start lg:gap-5">
        <Panel className="mb-3 items-center bg-[#FFF3DC] !p-6 lg:mb-0 lg:!p-8">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-600 text-[34px] font-extrabold leading-none text-white lg:h-24 lg:w-24 lg:text-[42px]">
            {name.trim() ? (
              name
                .trim()
                .match(/\p{L}\p{M}*/u)?.[0]
                ?.toUpperCase()
            ) : (
              <Ionicons name="person" size={38} color="#fff" />
            )}
          </span>
          <p className="lean mt-3 max-w-full break-words text-center text-[21px] font-extrabold leading-tight text-[#2A0F0A] lg:text-[25px]">
            {name.trim() || t("profile.namePlaceholder")}
          </p>
          {email ? (
            <>
              <p className="mt-1 max-w-full break-words text-center text-[14px] font-semibold text-ink-900">
                {email}
              </p>
              <p className="mt-0.5 text-center text-[13px] text-ink-700">
                {t("partner.signInWith")}
              </p>
            </>
          ) : null}
        </Panel>
        <Panel className="lg:!p-6">
          <h2 className="lean mb-3 text-[18px] font-extrabold text-[#2A0F0A] lg:mb-4 lg:text-[21px]">
            {t("partner.yourContact")}
          </h2>
          <TextField
            label={t("profile.name")}
            value={name}
            onChangeText={setName}
            placeholder={t("profile.namePlaceholder")}
            maxLength={100}
            autoComplete="name"
          />
          <TextField
            label={t("profile.phone")}
            value={phone}
            onChangeText={setPhone}
            placeholder="98765 43210"
            keyboardType="phone-pad"
            maxLength={20}
            autoComplete="tel"
          />
          {error ? (
            <Text accessibilityRole="alert" className="mb-3 text-center font-bold text-red-700">
              {error}
            </Text>
          ) : null}
          <div className="flex flex-col lg:max-w-[260px]">
            <BigButton title={t("common.save")} loading={save.isPending} onPress={submit} />
          </div>
        </Panel>
      </div>
    </ScrollView>
  );
}

/**
 * "Close my account". A partner's account is tied to orders and money that is still owed, so the
 * DEat team closes it: this asks first, then sends the request into the support chat.
 */
export function CloseAccountRow({ api }) {
  const t = useT();
  const queryClient = useQueryClient();
  const ask = useMutation({
    mutationFn: () => api.post("/v1/chat", { body: CLOSE_REQUEST }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat"] });
      router.push("/support");
    },
    onError: (e) => Alert.alert(t("partner.couldNotSendYourRequest"), errorText(e)),
  });
  return (
    <MenuRow
      icon="person-remove-outline"
      label={t("partner.closeMyAccount")}
      onPress={() =>
        Alert.alert(t("partner.closeMyAccount"), t("partner.theDeatTeamWillSettleWhat"), [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("partner.sendRequest"),
            style: "destructive",
            onPress: () => !ask.isPending && ask.mutate(),
          },
        ])
      }
    />
  );
}

/** Shown for a link that leads nowhere (an old or mistyped one). `help` adds the support button. */
export function NotFoundScreen({ icon = "restaurant", help = true }) {
  const t = useT();
  return (
    <Screen>
      <PageHeader title="" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 24 }}
      >
        <View className="items-center">
          <View className="h-40 w-40 items-center justify-center rounded-full bg-brand-50">
            <Ionicons name={icon} size={76} color={BRAND} />
          </View>
          <Text className="mt-5 text-[52px] font-black leading-[60px] text-brand-600">404</Text>
          <Text className="mt-1 text-center text-[22px] font-extrabold text-ink-900">
            {t("notFound.title")}
          </Text>
          <Text className="mb-6 mt-2 text-center text-[15px] leading-[21px] text-ink-700">
            {t("notFound.hint")}
          </Text>
          <View className="w-full" style={{ gap: 10 }}>
            <BigButton title={t("customer.goHome")} onPress={() => router.replace("/")} />
            {help ? (
              <BigButton
                title={t("customer.helpSupport")}
                variant="outline"
                onPress={() => router.push("/support")}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
