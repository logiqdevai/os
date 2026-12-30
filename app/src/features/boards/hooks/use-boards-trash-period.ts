import { usePermissions } from "@/hooks/use-permission";
import { useTrashSettings } from "@/features/trash/hooks/use-trash";
import { getTrashRetentionLabel } from "@/config/constants/dropdowns/shared/trash-retention.options";

/**
 * How long a trashed board stays restorable (the Boards trash period from the shared trash settings), as copy:
 * "for 30 days" / "until it is deleted permanently by hand" / "for the Boards trash period" while unknown.
 */
export function useBoardsTrashPeriod() {
    const p = usePermissions();
    const settings = useTrashSettings(p.canAny("boards.boards.delete", "boards.trash.manage"));
    const days = settings.data?.apps.find((a) => a.module === "BOARDS")?.effective_days;
    if (days === undefined) return { days, restoreFor: "for the Boards trash period" };
    if (days === null) return { days, restoreFor: "until it is deleted permanently" };
    return { days, restoreFor: `for ${getTrashRetentionLabel(days)}` };
}
