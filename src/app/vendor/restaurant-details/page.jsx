import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/vendor/screens/restaurant-details";

export const metadata = { title: "Restaurant details" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
