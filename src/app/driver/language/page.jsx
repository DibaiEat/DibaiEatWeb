import { Suspense } from "react";
import Screen from "@/driver/screens/language";

export const metadata = { title: "Language" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
