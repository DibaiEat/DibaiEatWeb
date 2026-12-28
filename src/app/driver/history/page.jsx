import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/driver/screens/history";

export const metadata = { title: "Deliveries" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
