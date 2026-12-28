import { Suspense } from "react";
import Screen from "@/customer/screens/cart";

export const metadata = { title: "Your cart" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
