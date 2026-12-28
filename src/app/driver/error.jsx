"use client";

import { ErrorPage } from "@/core/error-page";

export default function PageError(props) {
  return <ErrorPage {...props} home="/driver" />;
}
