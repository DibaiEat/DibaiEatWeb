import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { getMyRestaurants } from "@/vendor/api/endpoints";

const useSelection = create((set) => ({
  selectedId: null,
  select: (id) => set({ selectedId: id }),
}));

/** The restaurants this person works at, and the one currently selected. */
export function useRestaurant() {
  const { selectedId, select } = useSelection();
  const query = useQuery({ queryKey: ["my-restaurants"], queryFn: getMyRestaurants });
  const list = query.data?.restaurants ?? [];
  const current = list.find((r) => r.id === selectedId) ?? list[0] ?? null;
  return { ...query, restaurants: list, restaurant: current, select };
}
