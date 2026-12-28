import { Suspense } from "react";
import Screen from "@/driver/screens/login";

export const metadata = { title: "Sign in" };

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
