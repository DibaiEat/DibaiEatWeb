import { notFound } from "next/navigation";

/** Any address that has no page of its own: the designed 404 page, with a real 404 status. */
export default function Missing() {
  notFound();
}
