import { Suspense } from "react";
import { SignedInOnly } from "@/core/partner-shell";
import Screen from "@/vendor/screens/menu-item";

export const metadata = { title: "Dish" };

export default function Page() {
  return (
    <Suspense>
      <SignedInOnly>
        <Screen />
      </SignedInOnly>
    </Suspense>
  );
}
