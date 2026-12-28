import { Suspense } from "react";
import Screen from "@/customer/screens/search";

export const metadata = { title: "Explore food" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
