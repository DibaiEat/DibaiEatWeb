import { Suspense } from "react";
import { NeedAccount } from "@/customer/need-account";
import Screen from "@/customer/screens/wallet";

export const metadata = { title: "Wallet" };

export default function Page() {
  return (
    <Suspense>
      <NeedAccount>
        <Screen />
      </NeedAccount>
    </Suspense>
  );
}
