"use client";

import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  setAnnouncementActiveAction,
  updateAnnouncementAction,
} from "@/lib/actions/admin/announcement-actions";
import {
  Announcement,
  ANNOUNCEMENT_LEVELS,
  AnnouncementLevel,
  isLive,
} from "@/lib/brewcc/announcements";
import { AnnouncementCard } from "@/ui/layout/announcements";
import { Button, Switch } from "@dub/ui";
import { cn } from "@dub/utils";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

type Form = {
  title: string;
  message: string;
  level: AnnouncementLevel;
  linkUrl: string;
  linkLabel: string;
  audience: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
};

const EMPTY: Form = {
  title: "",
  message: "",
  level: "info",
  linkUrl: "",
  linkLabel: "",
  audience: "",
  startsAt: "",
  endsAt: "",
  active: true,
};

// ISO -> value for <input type="datetime-local"> in the admin's own timezone
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// datetime-local value -> ISO (the browser reads it in the admin's timezone)
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : "");

const formFrom = (a: Announcement): Form => ({
  title: a.title,
  message: a.message,
  level: a.level,
  linkUrl: a.linkUrl ?? "",
  linkLabel: a.linkLabel ?? "",
  audience: a.audience.join("\n"),
  startsAt: toLocalInput(a.startsAt),
  endsAt: toLocalInput(a.endsAt),
  active: a.active,
});

const toInput = (f: Form) => ({
  title: f.title,
  message: f.message,
  level: f.level,
  linkUrl: f.linkUrl,
  linkLabel: f.linkLabel,
  audience: f.audience
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean),
  startsAt: fromLocalInput(f.startsAt),
  endsAt: fromLocalInput(f.endsAt),
  active: f.active,
});

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

const inputCls =
  "w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-sm placeholder:text-neutral-400";

function status(a: Announcement) {
  if (!a.active) return { label: "Off", cls: "bg-neutral-100 text-neutral-600" };
  if (isLive(a)) return { label: "Live", cls: "bg-green-100 text-green-800" };
  if (a.startsAt && new Date(a.startsAt) > new Date())
    return { label: "Scheduled", cls: "bg-blue-100 text-blue-800" };
  return { label: "Ended", cls: "bg-neutral-100 text-neutral-600" };
}

export function NotificationsManager({
  announcements,
}: {
  announcements: Announcement[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Form>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);

  const onError = ({ error }: { error: { serverError?: string; validationErrors?: unknown } }) =>
    toast.error(
      error.serverError ||
        (error.validationErrors ? "Please check the fields." : "Failed."),
    );

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
  };

  const create$ = useAction(createAnnouncementAction, {
    onSuccess: () => {
      toast.success("Notification sent.");
      reset();
      router.refresh();
    },
    onError,
  });
  const update$ = useAction(updateAnnouncementAction, {
    onSuccess: () => {
      toast.success("Notification updated.");
      reset();
      router.refresh();
    },
    onError,
  });
  const toggle$ = useAction(setAnnouncementActiveAction, {
    onSuccess: () => router.refresh(),
    onError,
  });
  const delete$ = useAction(deleteAnnouncementAction, {
    onSuccess: () => {
      toast.success("Notification deleted.");
      router.refresh();
    },
    onError,
  });

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = toInput(form);
    if (editingId) update$.execute({ id: editingId, data });
    else create$.execute(data);
  };

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        {/* form */}
        <form
          onSubmit={submit}
          className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-neutral-900">
              {editingId ? "Edit notification" : "New notification"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={reset}
                className="text-sm text-neutral-500 hover:text-neutral-800"
              >
                Cancel editing
              </button>
            )}
          </div>

          <div>
            <label htmlFor="n-title" className="mb-1 block text-sm text-neutral-700">
              Title
            </label>
            <input
              id="n-title"
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="Scheduled maintenance tonight"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="n-message" className="mb-1 block text-sm text-neutral-700">
              Message
            </label>
            <textarea
              id="n-message"
              rows={3}
              maxLength={1000}
              value={form.message}
              onChange={(e) => set("message", e.target.value)}
              placeholder="Short links keep working; the dashboard may be slow between 23:00 and 23:30 WIB."
              className={inputCls}
            />
          </div>

          <div>
            <span className="mb-1 block text-sm text-neutral-700">Type</span>
            <div className="flex flex-wrap gap-2">
              {ANNOUNCEMENT_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => set("level", level)}
                  className={cn(
                    "rounded-md border px-3 py-1 text-sm capitalize",
                    form.level === level
                      ? "border-neutral-900 bg-neutral-900 text-white"
                      : "border-neutral-300 text-neutral-600 hover:bg-neutral-50",
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
            <div>
              <label htmlFor="n-link" className="mb-1 block text-sm text-neutral-700">
                Button link <span className="text-neutral-400">(optional)</span>
              </label>
              <input
                id="n-link"
                value={form.linkUrl}
                onChange={(e) => set("linkUrl", e.target.value)}
                placeholder="https://… or /settings"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="n-link-label" className="mb-1 block text-sm text-neutral-700">
                Button text
              </label>
              <input
                id="n-link-label"
                maxLength={40}
                value={form.linkLabel}
                onChange={(e) => set("linkLabel", e.target.value)}
                placeholder="Learn more"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="n-audience" className="mb-1 block text-sm text-neutral-700">
              Audience <span className="text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="n-audience"
              rows={2}
              value={form.audience}
              onChange={(e) => set("audience", e.target.value)}
              placeholder="Empty = all users. Or user emails, one per line."
              className={inputCls}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="n-start" className="mb-1 block text-sm text-neutral-700">
                Show from <span className="text-neutral-400">(optional)</span>
              </label>
              <input
                id="n-start"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => set("startsAt", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="n-end" className="mb-1 block text-sm text-neutral-700">
                Show until <span className="text-neutral-400">(optional)</span>
              </label>
              <input
                id="n-end"
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => set("endsAt", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
            <label className="flex items-center gap-2 text-sm text-neutral-700">
              <Switch checked={form.active} fn={(v: boolean) => set("active", v)} />
              Active
            </label>
            <Button
              type="submit"
              text={editingId ? "Save changes" : "Send notification"}
              className="h-9 w-fit"
              loading={create$.isPending || update$.isPending}
            />
          </div>
        </form>

        {/* list */}
        <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="border-b border-neutral-100 px-5 py-3">
            <h2 className="font-medium text-neutral-900">
              Sent notifications ({announcements.length})
            </h2>
          </div>
          {!announcements.length ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500">
              No notifications yet.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {announcements.map((a) => {
                const s = status(a);
                return (
                  <li key={a.id} className="flex flex-wrap items-start gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", s.cls)}>
                          {s.label}
                        </span>
                        <span className="text-xs capitalize text-neutral-500">{a.level}</span>
                        <span className="truncate font-medium text-neutral-900">{a.title}</span>
                      </div>
                      {a.message && (
                        <p className="mt-0.5 line-clamp-2 text-sm text-neutral-600">{a.message}</p>
                      )}
                      <p className="mt-1 text-xs text-neutral-400">
                        {a.audience.length
                          ? `${a.audience.length} user${a.audience.length > 1 ? "s" : ""}`
                          : "All users"}
                        {" · created "}
                        {fmt(a.createdAt)}
                        {a.startsAt && ` · from ${fmt(a.startsAt)}`}
                        {a.endsAt && ` · until ${fmt(a.endsAt)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Switch
                        checked={a.active}
                        disabled={toggle$.isPending}
                        fn={(v: boolean) => toggle$.execute({ id: a.id, active: v })}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(a.id);
                          setForm(formFrom(a));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="text-sm text-neutral-600 hover:text-neutral-900"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={delete$.isPending}
                        onClick={() => {
                          if (confirm(`Delete "${a.title}"? Users will stop seeing it.`))
                            delete$.execute({ id: a.id });
                        }}
                        className="text-sm text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* preview */}
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <div className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">
          Preview
        </div>
        <AnnouncementCard
          announcement={{
            id: "preview",
            title: form.title || "Notification title",
            message: form.message,
            level: form.level,
            linkUrl: form.linkUrl || null,
            linkLabel: form.linkLabel || null,
            createdAt: new Date().toISOString(),
          }}
          onDismiss={() => {}}
        />
      </aside>
    </div>
  );
}
