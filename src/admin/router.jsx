"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";

/** The admin panel lives under /admin; its pages only ever say "/orders". */
const BASE = "/admin";
const full = (to) => (to === "/" ? BASE : BASE + to);

export const Link = ({ to, ...props }) => <NextLink href={full(to)} prefetch={false} {...props} />;

export function useLocation() {
  const pathname = usePathname() ?? BASE;
  return { pathname: pathname.slice(BASE.length) || "/" };
}

export function NavLink({ to, end: _end, className, ...props }) {
  const { pathname } = useLocation();
  const isActive = pathname === to;
  return (
    <Link
      to={to}
      aria-current={isActive ? "page" : undefined}
      className={typeof className === "function" ? className({ isActive }) : className}
      {...props}
    />
  );
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to, { replace } = {}) => (replace ? router.replace(full(to)) : router.push(full(to))),
    [router],
  );
}
