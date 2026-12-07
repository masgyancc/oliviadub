import "server-only";

import { prisma } from "@/lib/prisma";
import {
  Announcement,
  isForUser,
  isLive,
  PublicAnnouncement,
} from "./announcements";

const KEY = "announcements";

export async function getAnnouncements(): Promise<Announcement[]> {
  const row = await prisma.platformSetting.findUnique({
    where: { key: KEY },
    select: { value: true },
  });
  if (!row) return [];
  try {
    const list = JSON.parse(row.value);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveAnnouncements(
  list: Announcement[],
  adminId: string,
) {
  const value = JSON.stringify(list);
  await prisma.platformSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value, updatedById: adminId },
    update: { value, updatedById: adminId },
  });
}

// live notifications for one user, newest first, without admin-only fields
export async function getAnnouncementsForUser(
  email: string | null | undefined,
): Promise<PublicAnnouncement[]> {
  const now = new Date();
  return (await getAnnouncements())
    .filter((a) => isLive(a, now) && isForUser(a, email))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, title, message, level, linkUrl, linkLabel, createdAt }) => ({
      id,
      title,
      message,
      level,
      linkUrl,
      linkLabel,
      createdAt,
    }));
}
