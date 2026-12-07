"use client";

import type {
  AnnouncementLevel,
  PublicAnnouncement,
} from "@/lib/brewcc/announcements";
import { cn, fetcher } from "@dub/utils";
import {
  CircleCheck,
  Info,
  OctagonAlert,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";

// BrewCC: notifications posted by a master admin (Admin → Notifications), shown as
// cards in the bottom-right corner of the dashboard until the user closes them.

const DISMISSED_KEY = "brewcc-dismissed-announcements";
const MAX_VISIBLE = 3;

const LEVEL_STYLE: Record<
  AnnouncementLevel,
  { icon: typeof Info; bar: string; iconCls: string }
> = {
  info: { icon: Info, bar: "bg-blue-500", iconCls: "text-blue-600" },
  success: { icon: CircleCheck, bar: "bg-green-500", iconCls: "text-green-600" },
  warning: { icon: TriangleAlert, bar: "bg-amber-500", iconCls: "text-amber-600" },
  critical: { icon: OctagonAlert, bar: "bg-red-500", iconCls: "text-red-600" },
};

function readDismissed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function AnnouncementCard({
  announcement: a,
  onDismiss,
}: {
  announcement: PublicAnnouncement;
  onDismiss: () => void;
}) {
  const style = LEVEL_STYLE[a.level] ?? LEVEL_STYLE.info;
  const Icon = style.icon;
  const external = a.linkUrl ? /^https?:\/\//i.test(a.linkUrl) : false;

  return (
    <div
      role="status"
      className="pointer-events-auto relative flex w-full gap-3 overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 pl-5 shadow-lg"
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", style.bar)} />
      <Icon className={cn("mt-0.5 size-5 shrink-0", style.iconCls)} />
      <div className="min-w-0 flex-1">
        <p className="pr-5 text-sm font-semibold text-neutral-900">{a.title}</p>
        {a.message && (
          <p className="mt-1 whitespace-pre-line break-words text-sm text-neutral-600">
            {a.message}
          </p>
        )}
        {a.linkUrl && (
          <a
            href={a.linkUrl}
            {...(external && { target: "_blank", rel: "noopener noreferrer" })}
            className="mt-2 inline-block text-sm font-medium text-neutral-900 underline underline-offset-2 hover:text-neutral-600"
          >
            {a.linkLabel || "Learn more"}
          </a>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Close notification"
        className="absolute right-2 top-2 rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

export function Announcements() {
  const { data } = useSWR<PublicAnnouncement[]>("/api/announcements", fetcher, {
    refreshInterval: 5 * 60 * 1000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  });

  // null until read from localStorage, so nothing flashes before we know what's closed
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => setDismissed(readDismissed()), []);

  const dismiss = useCallback((id: string) => {
    setDismissed((prev) => {
      const next = [...new Set([...(prev ?? []), id])];
      // keep only ids that still exist, so the list doesn't grow forever
      const live = new Set((data ?? []).map((a) => a.id));
      const kept = next.filter((x) => live.has(x) || x === id);
      try {
        localStorage.setItem(DISMISSED_KEY, JSON.stringify(kept));
      } catch {
        // storage full or blocked: the card still closes for this visit
      }
      return kept;
    });
  }, [data]);

  if (!Array.isArray(data) || dismissed === null) return null;
  const visible = data.filter((a) => !dismissed.includes(a.id)).slice(0, MAX_VISIBLE);
  if (!visible.length) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-40 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {visible.map((a) => (
        <AnnouncementCard key={a.id} announcement={a} onDismiss={() => dismiss(a.id)} />
      ))}
    </div>
  );
}
