import * as z from "zod/v4";

// BrewCC: notifications a master admin posts to users' dashboards. Stored as one JSON
// list in PlatformSetting (no migration needed); shown as dismissible cards in the app.

export const ANNOUNCEMENT_LEVELS = [
  "info",
  "success",
  "warning",
  "critical",
] as const;
export type AnnouncementLevel = (typeof ANNOUNCEMENT_LEVELS)[number];

export const MAX_ANNOUNCEMENTS = 50;

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? new Date(v).toISOString() : null))
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Invalid date.");

// what the admin form sends
export const announcementInputSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required.").max(120),
    message: z.string().trim().max(1000).default(""),
    level: z.enum(ANNOUNCEMENT_LEVELS).default("info"),
    linkUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null)
      .refine(
        (v) => v === null || /^https?:\/\//i.test(v) || v.startsWith("/"),
        "Link must start with https://, http:// or /",
      ),
    linkLabel: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => v || null),
    // empty = every user; otherwise only these emails
    audience: z
      .array(z.string().trim().toLowerCase().email())
      .max(500)
      .default([]),
    startsAt: optionalDate,
    endsAt: optionalDate,
    active: z.boolean().default(true),
  })
  .refine(
    (a) => !a.startsAt || !a.endsAt || a.startsAt < a.endsAt,
    { message: "End must be after start.", path: ["endsAt"] },
  );
export type AnnouncementInput = z.input<typeof announcementInputSchema>;

export type Announcement = z.output<typeof announcementInputSchema> & {
  id: string;
  createdAt: string;
  createdById: string;
};

// what a user's dashboard receives
export type PublicAnnouncement = Pick<
  Announcement,
  "id" | "title" | "message" | "level" | "linkUrl" | "linkLabel" | "createdAt"
>;

export function isLive(a: Announcement, now = new Date()) {
  if (!a.active) return false;
  if (a.startsAt && new Date(a.startsAt) > now) return false;
  if (a.endsAt && new Date(a.endsAt) <= now) return false;
  return true;
}

export function isForUser(a: Announcement, email: string | null | undefined) {
  if (!a.audience.length) return true;
  return !!email && a.audience.includes(email.toLowerCase());
}
