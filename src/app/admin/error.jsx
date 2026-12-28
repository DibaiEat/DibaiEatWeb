"use client";

import { useEffect } from "react";
import { Button } from "@/admin/components/ui.jsx";

export default function PageError({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold text-ink">Something went wrong</h1>
      <p className="text-sm text-muted">This page could not be shown. Your data is safe.</p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
