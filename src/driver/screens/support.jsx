"use client";

import { SupportScreen } from "@/core/partner-screens";
import { api } from "@/driver/lib/api";

export default function Support() {
  return <SupportScreen api={api} />;
}
