import { Suspense } from "react";
import Screen from "@/customer/screens/coupons";

export const metadata = { title: "Coupons and offers" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
