import { Suspense } from "react";
import { NeedAccount } from "@/customer/need-account";
import Screen from "@/customer/screens/schedule";

export const metadata = { title: "Schedule an order" };

export default function Page() {
  return (
    <Suspense>
      <NeedAccount>
        <Screen />
      </NeedAccount>
    </Suspense>
  );
}
