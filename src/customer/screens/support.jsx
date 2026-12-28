"use client";

import { Ionicons } from "@/native/icons";
import { useT } from "@/core/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "@/native/router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Pressable, Text, TextInput, View, toast } from "@/native";
import { getChat, markChatRead, sendChat } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { EmptyState, ErrorState, Loading, Screen, errorText } from "@/customer/components/ui";
import { formatDateTime } from "@/customer/lib/format";

const POLL_MS = 4000;

/**
 * Chat with the DEat team. The app asks for the latest messages every few seconds while this screen
 * is open (cheap: 50 rows at most). It can only ever read its own conversation; who wrote a message
 * is decided by the server, so nobody can pose as "the team".
 */
export default function Support() {
  const t = useT();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(true);
  const listRef = useRef(null);

  // Poll only while this screen is in front.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const chat = useQuery({
    queryKey: ["chat"],
    queryFn: getChat,
    refetchInterval: focused ? POLL_MS : false,
  });
  const messages = chat.data?.messages ?? [];
  const lastId = messages.at(-1)?.id;
  const unread = chat.data?.thread?.unread;

  useEffect(() => {
    if (unread) markChatRead().catch(() => {});
  }, [unread, lastId]);
  useEffect(() => {
    listRef.current?.scrollToEnd?.({ animated: true });
  }, [lastId]);

  const send = useMutation({
    mutationFn: (body) => sendChat(body),
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["chat"] });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("support.title")} art="chat" />
      <View className="mx-4 flex-1 rounded-t-[28px] bg-white px-4 pt-3 shadow-[0_10px_34px_rgba(120,40,10,.08)] md:mb-6 md:rounded-[32px] md:px-7 md:pt-5">
        {chat.isLoading ? (
          <Loading />
        ) : chat.isError ? (
          <ErrorState error={chat.error} onRetry={chat.refetch} />
        ) : (
          <KeyboardAvoidingView className="flex-1" behavior="padding">
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(m) => String(m.id)}
              ListEmptyComponent={
                <EmptyState art="mail" title={t("support.title")} message={t("support.empty")} />
              }
              contentContainerStyle={{ paddingVertical: 8 }}
              renderItem={({ item: m }) => (
                <View
                  className={`mb-2 flex-row ${m.from === "me" ? "justify-end" : "justify-start"}`}
                >
                  <View
                    className={`max-w-[82%] rounded-[22px] px-4 py-2.5 md:max-w-[62%] md:px-5 md:py-3 ${
                      m.from === "me" ? "rounded-br-sm bg-brand-600" : "rounded-bl-sm bg-[#FFF1DC]"
                    }`}
                  >
                    <Text
                      className={`text-[15px] md:text-[16px] ${m.from === "me" ? "text-white" : "text-ink-900"}`}
                    >
                      {m.body}
                    </Text>
                    <Text
                      className={`mt-1 text-[10px] ${m.from === "me" ? "text-white/80" : "text-ink-500"}`}
                    >
                      {m.from === "me" ? t("support.you") : t("support.team")} •{" "}
                      {formatDateTime(m.createdAt)}
                    </Text>
                  </View>
                </View>
              )}
            />
            <View className="flex-row items-end gap-2 pb-4 pt-2">
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setText(v);
                }}
                placeholder={t("support.placeholder")}
                placeholderTextColor="#B8B8C0"
                maxLength={1000}
                multiline
                className="max-h-28 min-h-[48px] flex-1 rounded-[26px] border border-ink-100 bg-[#FFF8EE] px-5 py-3 text-ink-900"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("common.send")}
                disabled={!text.trim() || send.isPending}
                onPress={() => send.mutate(text.trim())}
                className={`h-[52px] flex-row items-center justify-center gap-2 rounded-full bg-brand-600 px-5 md:px-7 ${
                  !text.trim() || send.isPending ? "opacity-50" : "active:opacity-80"
                }`}
              >
                <Ionicons name="send" size={18} color="#fff" />
                <Text className="hidden font-extrabold text-white min-[420px]:flex">
                  {t("common.send")}
                </Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        )}
      </View>
    </Screen>
  );
}
