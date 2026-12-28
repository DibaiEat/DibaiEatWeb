import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/vendor/screens/opening-hours";

export const metadata = { title: "Opening hours" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
