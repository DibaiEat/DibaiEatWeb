import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useT } from "@/core/i18n";
import { errorText } from "@/core/ui";
import { Alert } from "@/native";
import { getMe, setOnline } from "@/driver/api/endpoints";
import { getCurrentCoords } from "@/driver/lib/tracking";

/** The rider's own state, and switching between online and offline. */
export function useOnline() {
  const t = useT();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, refetchInterval: 15_000 });
  const toggle = useMutation({
    mutationFn: async (goOnline) => {
      if (!goOnline) return setOnline({ online: false });
      const coords = await getCurrentCoords();
      if (!coords) throw new Error(t("partner.locationPermissionIsNeededToReceive"));
      return setOnline({ online: true, ...coords });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
    onError: (e) => Alert.alert(t("partner.couldNotChangeStatus"), errorText(e)),
  });
  return {
    me,
    online: Boolean(me.data?.isOnline),
    approved: me.data?.status === "approved",
    busy: toggle.isPending,
    setOnline: toggle.mutate,
  };
}
