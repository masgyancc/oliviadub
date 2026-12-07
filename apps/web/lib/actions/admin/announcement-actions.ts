"use server";

import {
  Announcement,
  announcementInputSchema,
  MAX_ANNOUNCEMENTS,
} from "@/lib/brewcc/announcements";
import {
  getAnnouncements,
  saveAnnouncements,
} from "@/lib/brewcc/announcements-server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import { masterAdminActionClient } from "../safe-action";

// BrewCC: dashboard notifications managed by master admins (authorized server-side by
// masterAdminActionClient) and written to AdminAuditLog like every other admin action.

const audit = (actorId: string, action: string, a: Announcement) =>
  prisma.adminAuditLog.create({
    data: {
      actorId,
      action: `announcement.${action}`,
      toValue: `${a.id}: ${a.title}`.slice(0, 190),
    },
  });

export const createAnnouncementAction = masterAdminActionClient
  .inputSchema(announcementInputSchema)
  .action(async ({ parsedInput, ctx }) => {
    const list = await getAnnouncements();
    if (list.length >= MAX_ANNOUNCEMENTS) {
      throw new Error(
        `You can keep up to ${MAX_ANNOUNCEMENTS} notifications. Delete old ones first.`,
      );
    }
    const item: Announcement = {
      ...parsedInput,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      createdById: ctx.user.id,
    };
    await saveAnnouncements([item, ...list], ctx.user.id);
    await audit(ctx.user.id, "create", item);
    revalidatePath("/admin/notifications");
  });

export const updateAnnouncementAction = masterAdminActionClient
  .inputSchema(
    z.object({ id: z.string().min(1), data: announcementInputSchema }),
  )
  .action(async ({ parsedInput: { id, data }, ctx }) => {
    const list = await getAnnouncements();
    const current = list.find((a) => a.id === id);
    if (!current) throw new Error("Notification not found.");

    const updated: Announcement = { ...current, ...data };
    await saveAnnouncements(
      list.map((a) => (a.id === id ? updated : a)),
      ctx.user.id,
    );
    await audit(ctx.user.id, "update", updated);
    revalidatePath("/admin/notifications");
  });

export const setAnnouncementActiveAction = masterAdminActionClient
  .inputSchema(z.object({ id: z.string().min(1), active: z.boolean() }))
  .action(async ({ parsedInput: { id, active }, ctx }) => {
    const list = await getAnnouncements();
    const current = list.find((a) => a.id === id);
    if (!current) throw new Error("Notification not found.");

    const updated = { ...current, active };
    await saveAnnouncements(
      list.map((a) => (a.id === id ? updated : a)),
      ctx.user.id,
    );
    await audit(ctx.user.id, active ? "activate" : "deactivate", updated);
    revalidatePath("/admin/notifications");
  });

export const deleteAnnouncementAction = masterAdminActionClient
  .inputSchema(z.object({ id: z.string().min(1) }))
  .action(async ({ parsedInput: { id }, ctx }) => {
    const list = await getAnnouncements();
    const current = list.find((a) => a.id === id);
    if (!current) return;

    await saveAnnouncements(
      list.filter((a) => a.id !== id),
      ctx.user.id,
    );
    await audit(ctx.user.id, "delete", current);
    revalidatePath("/admin/notifications");
  });
