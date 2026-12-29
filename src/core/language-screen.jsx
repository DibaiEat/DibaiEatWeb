import { router } from "@/native/router";
import { Pressable, ScrollView, Text, View } from "@/native";
import { useI18n, useT } from "@/core/i18n";
import { Ionicons } from "@/native/icons";
import { Button, Screen } from "@/core/ui";

/** Language picker shared by every app. Rendered by each app at its /language route. */
export function LanguageScreen({ header = null, wide = false }) {
  const t = useT();
  const { code, languages, setLanguage } = useI18n();

  return (
    <Screen padded={!header} wide={wide}>
      {header ?? (
        <View className="mb-2 mt-2 flex-row items-center justify-between">
          <Text className="text-2xl font-extrabold text-ink-900">{t("language.title")}</Text>
          <Button
            title={t("common.close")}
            variant="ghost"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          />
        </View>
      )}
      <ScrollView showsVerticalScrollIndicator={false} className={header ? "px-4" : ""}>
        <div className="grid gap-3 md:grid-cols-2">
          {languages.map((l) => {
            const selected = l.code === code;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setLanguage(l.code)}
                className={`flex-row items-center rounded-2xl border-2 bg-white p-4 active:bg-brand-50 md:p-6 ${
                  selected ? "border-brand-600" : "border-ink-100 hover:border-brand-200"
                }`}
              >
                <span className="mr-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-[22px] font-extrabold text-brand-600 md:h-16 md:w-16 md:text-[28px]">
                  {/* the first letter of the language in its own script */}
                  {l.nativeName.match(/\p{L}\p{M}*/u)?.[0]}
                </span>
                <View className="flex-1">
                  <Text className="text-[17px] font-extrabold text-ink-900 md:text-[21px]">
                    {l.nativeName}
                  </Text>
                  {l.name !== l.nativeName ? (
                    <Text className="text-sm text-ink-500">{l.name}</Text>
                  ) : null}
                </View>
                {selected ? <Ionicons name="checkmark-circle" size={28} color="#D8201C" /> : null}
              </Pressable>
            );
          })}
        </div>
      </ScrollView>
    </Screen>
  );
}
