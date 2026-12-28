import { Suspense } from "react";
import { NeedAccount } from "@/customer/need-account";
import Screen from "@/customer/screens/checkout";

export const metadata = { title: "Checkout" };

export default function Page() {
  return (
    <Suspense>
      <NeedAccount>
        <Screen />
      </NeedAccount>
    </Suspense>
  );
}
