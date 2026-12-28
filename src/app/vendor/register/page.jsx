import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/vendor/screens/register";

export const metadata = { title: "Register your restaurant" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
