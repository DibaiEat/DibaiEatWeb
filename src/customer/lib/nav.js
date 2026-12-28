import { router } from "@/native/router";

/** Back, or Home when there is nothing behind this page (opened from a link). */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));
