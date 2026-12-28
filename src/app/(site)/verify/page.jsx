import { Suspense } from "react";
import Screen from "@/customer/screens/verify";

export const metadata = { title: "Enter the code" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
