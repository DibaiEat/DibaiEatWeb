import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/vendor/screens/earnings";

export const metadata = { title: "Earnings" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
