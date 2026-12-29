"use client";

import { SupportScreen } from "@/core/partner-screens";
import { api } from "@/driver/lib/api";

const TOPICS = ["partner.topicOffer", "partner.topicPayout"];

export default function Support() {
  return <SupportScreen api={api} topics={TOPICS} />;
}
