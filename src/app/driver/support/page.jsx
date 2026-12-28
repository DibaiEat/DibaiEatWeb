import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/driver/screens/support";

export const metadata = { title: "Help and support" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
