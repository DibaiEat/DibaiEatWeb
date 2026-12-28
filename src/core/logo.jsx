import { useId } from "react";
import { Text, View } from "@/native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "@/native/svg";

/** A gradient id of its own for every drawing: on web, two drawings with the same id clash. */
const useSvgId = (name) => `${name}${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

/**
 * The DEat logo: a serving cloche with speed lines, and the "DEAT / DibaiEat" wordmark.
 * `mono`: all of it in the colour of the text around it, for a coloured background.
 */
export function Logo({ mono = false }) {
  const cloche = useSvgId("cloche");
  const orange = mono ? "currentColor" : "#F2511E";
  return (
    <View className="flex-row items-center" accessibilityRole="image" accessibilityLabel="DEat">
      <Svg width={62} height={38} viewBox="0 0 124 76">
        <Defs>
          <LinearGradient id={cloche} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FF8A3D" />
            <Stop offset="1" stopColor="#F2511E" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="30" width="30" height="6" rx="3" fill={orange} />
        <Rect x="8" y="42" width="26" height="6" rx="3" fill={orange} />
        <Rect x="16" y="54" width="22" height="6" rx="3" fill={orange} />
        <Circle cx="80" cy="12" r="6" fill={orange} />
        <Path d="M40 56 A40 40 0 0 1 120 56 Z" fill={mono ? orange : `url(#${cloche})`} />
        <Path
          d="M52 46 A28 28 0 0 1 76 28"
          stroke={mono ? "#000" : "#fff"}
          strokeOpacity={mono ? "0.25" : "0.55"}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <Rect x="32" y="56" width="96" height="9" rx="4.5" fill={orange} />
      </Svg>
      <View className="ml-1">
        <Text
          className={`text-[26px] font-black italic leading-7 tracking-tight ${mono ? "" : "text-ink-900"}`}
        >
          DEAT
        </Text>
        <Text
          className={`-mt-0.5 text-[13px] font-extrabold italic leading-4 ${mono ? "" : "text-brand-500"}`}
        >
          DibaiEat
        </Text>
      </View>
    </View>
  );
}
