import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState } from "react";
import { api } from "../lib/api.js";

const ScopeContext = createContext(null);

/**
 * Which restaurant the restaurant-level pages (menu, POS, staff orders) are working on.
 * Staff see only the restaurants they work at; a super admin sees all of them.
 */
export function ScopeProvider({ children }) {
  const query = useQuery({
    queryKey: ["my-restaurants"],
    queryFn: () => api.get("/v1/restaurants/mine"),
  });
  const [selected, setSelected] = useState(null);
  const restaurants = useMemo(() => query.data?.restaurants ?? [], [query.data]);
  const current = restaurants.find((r) => r.id === selected) ?? restaurants[0] ?? null;

  const value = useMemo(
    () => ({
      restaurants,
      current,
      setCurrentId: setSelected,
      isLoading: query.isLoading,
      error: query.error,
    }),
    [restaurants, current, query.isLoading, query.error],
  );
  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export const useScope = () => useContext(ScopeContext);
