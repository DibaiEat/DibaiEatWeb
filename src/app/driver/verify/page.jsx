import { Suspense } from "react";
import Screen from "@/driver/screens/verify";

export const metadata = { title: "Enter the code" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
