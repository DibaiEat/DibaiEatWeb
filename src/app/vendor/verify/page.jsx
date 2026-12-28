import { Suspense } from "react";
import Screen from "@/vendor/screens/verify";

export const metadata = { title: "Enter the code" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
