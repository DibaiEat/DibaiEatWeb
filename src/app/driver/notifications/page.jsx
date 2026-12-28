import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/driver/screens/notifications";

export const metadata = { title: "Notifications" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
