import { Suspense } from "react";
import { NeedAccount } from "@/customer/need-account";
import Screen from "@/customer/screens/address-form";

export const metadata = { title: "Address" };

export default function Page() {
  return (
    <Suspense>
      <NeedAccount>
        <Screen />
      </NeedAccount>
    </Suspense>
  );
}
