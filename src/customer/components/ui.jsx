import { EmptyState as PlainEmptyState } from "@/core/ui";
import { TwoTone } from "@/customer/components/landing/section-head";
import { Stand } from "@/core/stand";
import { Text, View } from "@/native";

export * from "@/core/ui";

/** "Nothing here yet". With a picture it gets the look of the front page. */
export function EmptyState({ title, message, action, art }) {
  if (!art) return <PlainEmptyState title={title} message={message} action={action} />;
  return (
    <View className="items-center px-6 py-8 md:py-12">
      <Stand art={art} className="mb-6 w-[230px] md:w-[300px]" />
      <h2 className="headline lean relative isolate text-balance text-center text-[27px] text-[#2A0F0A] md:text-[40px]">
        <TwoTone text={title} />
      </h2>
      {message ? (
        <Text className="mt-3 max-w-md text-center text-[15px] leading-6 text-ink-700 md:text-[17px]">
          {message}
        </Text>
      ) : null}
      {action ? <View className="mt-5">{action}</View> : null}
    </View>
  );
}
