import { Suspense } from "react";
import Screen from "@/customer/screens/login";

export const metadata = { title: "Sign in" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
