"use client";

import useWorkspace from "@/lib/swr/use-workspace";
import { useAddStaffModal } from "@/ui/modals/add-staff-modal";
import { Button } from "@dub/ui";
import { UserPlus } from "@dub/ui/icons";
import { UserAvatar } from "@/ui/users/user-avatar";
import { fetcher, nFormatter, timeAgo } from "@dub/utils";
import Link from "next/link";
import useSWR from "swr";

export type StaffLinksItem = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  createdAt: string;
  linkCount: number;
  totalClicks: number;
  lastLinkAt: string | null;
};

export function useStaffLinks() {
  const { id: workspaceId, role } = useWorkspace();

  return useSWR<StaffLinksItem[]>(
    workspaceId && role === "owner"
      ? `/api/workspaces/${workspaceId}/staff-links`
      : null,
    fetcher,
    { keepPreviousData: true },
  );
}

export function AddStaffButton() {
  const { AddStaffModal, setShowAddStaffModal } = useAddStaffModal();
  return (
    <>
      <AddStaffModal />
      <Button
        text="Add staff"
        icon={<UserPlus className="size-4" />}
        onClick={() => setShowAddStaffModal(true)}
        className="h-9 rounded-lg px-3 text-sm"
      />
    </>
  );
}

export default function StaffLinksPageClient() {
  const { slug, role, loading: workspaceLoading } = useWorkspace();
  const { data: staff, error, isLoading } = useStaffLinks();

  if (!workspaceLoading && role && role !== "owner") {
    return (
      <p className="text-sm text-neutral-500">
        Only the workspace owner can view Staff Links.
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-red-600">
        Failed to load staff. Please refresh the page.
      </p>
    );
  }

  if (isLoading || workspaceLoading || !staff) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50"
          />
        ))}
      </div>
    );
  }

  if (staff.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center">
        <p className="text-sm font-medium text-neutral-800">No staff yet</p>
        <p className="mt-1 text-sm text-neutral-500">
          Add a staff account using the button above. Their links will show up here.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {staff.map((member) => (
        <Link
          key={member.id}
          href={`/${slug}/links/staff/${member.id}`}
          className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
        >
          <div className="flex items-center gap-3">
            <UserAvatar user={member} className="size-9" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-neutral-900">
                {member.name || member.email}
              </p>
              <p className="truncate text-xs text-neutral-500">
                {member.email}
              </p>
            </div>
          </div>
          <div className="flex items-end justify-between text-xs text-neutral-500">
            <div>
              <p className="text-lg font-semibold text-neutral-900">
                {nFormatter(member.linkCount, { full: true })}
              </p>
              <p>{member.linkCount === 1 ? "link" : "links"}</p>
            </div>
            <div className="text-right">
              <p>{nFormatter(member.totalClicks)} clicks</p>
              <p>
                {member.lastLinkAt
                  ? `Last link ${timeAgo(new Date(member.lastLinkAt))}`
                  : "No links yet"}
              </p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
