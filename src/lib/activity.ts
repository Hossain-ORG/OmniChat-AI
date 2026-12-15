import { prisma } from "@/lib/prisma";
import type { ActivityAction } from "@/lib/activity-labels";

/**
 * Record who did what in a workspace. Never throws and never blocks the action that called it:
 * a failed log write must not fail the order update it describes.
 */
export async function logActivity(input: {
  workspaceId: string;
  actorUserId: string | null;
  action: ActivityAction;
  /** Details only (codes, names, new status), shown after the translated label. */
  summary?: string;
  targetType?: string;
  targetId?: string;
}): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        workspaceId: input.workspaceId,
        actorUserId: input.actorUserId,
        action: input.action,
        summary: (input.summary ?? "").slice(0, 300),
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
      },
    });
  } catch (error) {
    console.error("[activity] log failed:", error);
  }
}
