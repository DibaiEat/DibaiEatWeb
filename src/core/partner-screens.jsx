import { normalizePhone } from "@/core/phone";
import { Ionicons } from "@/native/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "@/native/router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  toast,
} from "@/native";
import { formatDateTime } from "@/core/format";
import { useT } from "@/core/i18n";
import { BRAND, BigButton, MenuRow, PageHeader } from "@/core/partner-ui";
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

/** The inbox. `onOpenOrder(orderId)` opens an order; chat replies open the support screen. */
export function NotificationsScreen({ api, onOpenOrder }) {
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

  return (
    <Screen>
      <PageHeader
        title={t("notifications.title")}
        right={
          inbox.data?.unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              disabled={read.isPending}
              onPress={() => read.mutate({ all: true })}
              hitSlop={8}
              className="active:opacity-60"
            >
              <Text className="text-[13px] font-extrabold text-brand-600">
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
      ) : (
        <FlatList
          data={inbox.data.notifications}
          keyExtractor={(n) => n.id}
          refreshing={inbox.isRefetching}
          onRefresh={inbox.refetch}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={
            <EmptyState title={t("notifications.title")} message={t("notifications.empty")} />
          }
          renderItem={({ item: n }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => open(n)}
              className={`mb-2.5 flex-row rounded-[20px] border p-3.5 active:opacity-80 ${
                n.read ? "border-ink-100 bg-white" : "border-brand-100 bg-brand-50"
              }`}
            >
              <View className="mr-3 h-10 w-10 items-center justify-center rounded-xl bg-white">
                <Ionicons
                  name={n.data?.chat ? "chatbubble-ellipses-outline" : "receipt-outline"}
                  size={20}
                  color={BRAND}
                />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-extrabold text-ink-900">{n.title}</Text>
                <Text className="mt-0.5 text-[13px] text-ink-700">{n.body}</Text>
                <Text className="mt-1 text-[11px] text-ink-500">{formatDateTime(n.createdAt)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

/** Chat with the DEat team. The server decides who sent a message; polled only while in front. */
export function SupportScreen({ api }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(true);
  const list = useRef(null);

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

  return (
    <Screen>
      <PageHeader title={t("support.title")} />
      {chat.isLoading ? (
        <Loading />
      ) : chat.isError ? (
        <ErrorState error={chat.error} onRetry={chat.refetch} />
      ) : (
        <KeyboardAvoidingView className="flex-1" behavior="padding">
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(m) => String(m.id)}
            onContentSizeChange={() => list.current?.scrollToEnd?.({ animated: false })}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: 8 }}
            ListEmptyComponent={
              <EmptyState title={t("support.title")} message={t("support.empty")} />
            }
            renderItem={({ item: m }) => {
              const mine = m.from === "me";
              return (
                <View className={`mb-2 flex-row ${mine ? "justify-end" : "justify-start"}`}>
                  <View
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${
                      mine
                        ? "rounded-br-sm bg-brand-600"
                        : "rounded-bl-sm border border-ink-100 bg-white"
                    }`}
                  >
                    <Text className={`text-[15px] ${mine ? "text-white" : "text-ink-900"}`}>
                      {m.body}
                    </Text>
                    <Text className={`mt-1 text-[10px] ${mine ? "text-white/80" : "text-ink-500"}`}>
                      {mine ? t("support.you") : t("support.team")} • {formatDateTime(m.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
          <View className="flex-row items-end pb-4 pt-2" style={{ gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
              }}
              placeholder={t("support.placeholder")}
              placeholderTextColor="#B8B8C0"
              accessibilityLabel={t("support.placeholder")}
              maxLength={1000}
              multiline
              className="max-h-28 min-h-[48px] flex-1 rounded-3xl border border-ink-100 bg-white px-4 py-3 text-ink-900"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("common.send")}
              disabled={!canSend}
              onPress={() => send.mutate(text.trim())}
              className={`h-12 w-12 items-center justify-center rounded-full bg-brand-600 ${canSend ? "active:opacity-80" : "opacity-50"}`}
            >
              <Ionicons name="send" size={20} color="#fff" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

/** The signed-in person's own name and phone number. */
export function PersonalDetailsScreen({ api }) {
  const t = useT();
  const me = useQuery({ queryKey: ["profile"], queryFn: () => api.get("/v1/me") });
  return (
    <Screen>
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
      contentContainerStyle={{ paddingBottom: 24, paddingTop: 8 }}
    >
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
      <Text className="mb-5 text-[13px] text-ink-500">
        {t("auth.email")}: {email}
      </Text>
      {error ? <Text className="mb-3 text-center text-red-700">{error}</Text> : null}
      <BigButton title={t("common.save")} loading={save.isPending} onPress={submit} />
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
