"use client";

import { PersonalDetailsScreen } from "@/core/partner-screens";
import { api } from "@/driver/lib/api";

export default function PersonalDetails() {
  return <PersonalDetailsScreen api={api} />;
}
