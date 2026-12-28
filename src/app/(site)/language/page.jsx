import { Suspense } from "react";
import Screen from "@/customer/screens/language";

export const metadata = { title: "Language" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
