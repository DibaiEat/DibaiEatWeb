"use client";

import { SupportScreen } from "@/core/partner-screens";
import { api } from "@/vendor/lib/api";

const TOPICS = [
  "partner.topicOrder",
  "partner.topicPayout",
  "partner.topicMenu",
  "partner.topicDetails",
];

export default function Support() {
  return <SupportScreen api={api} topics={TOPICS} />;
}
