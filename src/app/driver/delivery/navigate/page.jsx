import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/driver/screens/navigate";

export const metadata = { title: "Route" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
