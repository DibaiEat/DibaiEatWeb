"use client";

import { useT } from "@/core/i18n";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, Text, View, toast } from "@/native";
import { deleteAccount } from "@/customer/api/endpoints";
import { AreaHeader } from "@/customer/components/home-ui";
import { Button, Card, Screen, TextField, errorText } from "@/customer/components/ui";
import { useAuth } from "@/customer/state/auth";

/**
 * Account deletion (an app-store requirement). The customer must type DELETE. If the wallet still
 * holds money the server says so first and the customer confirms the forfeit in a second step; open
 * orders must finish first. On success the device is signed out and all local data is wiped.
 */
export default function DeleteAccount() {
  const t = useT();
  const expire = useAuth((s) => s.expire);
  const [word, setWord] = useState("");
  const [forfeit, setForfeit] = useState(false);
  const [message, setMessage] = useState(null);

  const remove = useMutation({
    mutationFn: () => deleteAccount({ confirm: "DELETE", forfeitWalletBalance: forfeit }),
    onSuccess: async () => {
      toast.success(t("account.done"));
      await expire(); // wipes the tokens and every cached answer on this device
    },
    onError: (e) => {
      // wallet_balance: show the amount and ask once more; anything else is shown as it is
      if (e?.code === "wallet_balance") setForfeit(true);
      setMessage(errorText(e));
    },
  });

  const ready = word.trim() === "DELETE";
  return (
    <Screen padded={false}>
      <AreaHeader back showArea={false} title={t("account.title")} />
      <View className="flex-1 px-4 pt-3">
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card className="mb-4">
            <Text className="text-ink-700">{t("account.warning")}</Text>
          </Card>
          <TextField
            label={t("account.confirmLabel")}
            value={word}
            onChangeText={(v) => {
              setWord(v);
              setMessage(null);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="DELETE"
          />
          {message ? (
            <Text className="mb-3 rounded-xl bg-red-50 p-3 text-red-700">{message}</Text>
          ) : null}
          <Button
            title={forfeit ? t("account.confirmForfeit") : t("account.button")}
            variant="danger"
            loading={remove.isPending}
            disabled={!ready}
            onPress={() => {
              setMessage(null);
              remove.mutate();
            }}
          />
        </ScrollView>
      </View>
    </Screen>
  );
}
