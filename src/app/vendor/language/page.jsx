import { Suspense } from "react";
import Screen from "@/vendor/screens/language";

export const metadata = { title: "Language" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
