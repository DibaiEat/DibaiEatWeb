"use client";

import { SupportScreen } from "@/core/partner-screens";
import { api } from "@/vendor/lib/api";

export default function Support() {
  return <SupportScreen api={api} />;
}
