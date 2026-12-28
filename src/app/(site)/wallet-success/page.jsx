import { Suspense } from "react";
import { NeedAccount } from "@/customer/need-account";
import Screen from "@/customer/screens/wallet-success";

export const metadata = { title: "Wallet payment" };

export default function Page() {
  return (
    <Suspense>
      <NeedAccount>
        <Screen />
      </NeedAccount>
    </Suspense>
  );
}
