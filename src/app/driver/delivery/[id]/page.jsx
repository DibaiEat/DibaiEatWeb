import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/driver/screens/delivery";

export const metadata = { title: "Delivery" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
