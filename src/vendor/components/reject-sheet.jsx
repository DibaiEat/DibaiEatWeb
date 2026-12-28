import { useT } from "@/core/i18n";
import { Modal, Pressable, Text, View } from "@/native";
import { REJECT_REASONS } from "@/vendor/lib/order-actions";
import { Button } from "@/vendor/components/ui";

/** Asks why an order is being rejected, then calls onPick(reason). */
export function RejectSheet({ visible, busy, onPick, onClose }) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1" onPress={onClose} accessibilityLabel={t("common.close")} />
      <View className="rounded-t-3xl bg-white p-5 pb-8">
        <Text className="mb-3 text-lg font-extrabold text-ink-900">
          {t("partner.whyAreYouRejecting")}
        </Text>
        {Object.entries(REJECT_REASONS).map(([reason, label]) => (
          <Pressable
            key={reason}
            disabled={busy}
            onPress={() => onPick(reason)}
            className="mb-2 rounded-xl border border-ink-100 p-3 active:bg-red-50"
          >
            <Text className="text-ink-900">{t(label)}</Text>
          </Pressable>
        ))}
        <Button title={t("common.cancel")} variant="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}
