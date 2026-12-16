"use client";

import useWorkspace from "@/lib/swr/use-workspace";
import { UserAvatar } from "@/ui/users/user-avatar";
import { fetcher, nFormatter, timeAgo } from "@dub/utils";
import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { useStaffLinks } from "../page-client";

const PAGE_SIZE = 20;

type StaffLink = {
  id: string;
  domain: string;
  key: string;
  shortLink: string;
  url: string;
  clicks: number;
  archived: boolean;
  createdAt: string;
};

export default function StaffLinksDetailClient() {
  const { userId } = useParams() as { userId: string };
  const { id: workspaceId, role, loading: workspaceLoading } = useWorkspace();
  const { data: staff, isLoading: staffLoading } = useStaffLinks();
  const [page, setPage] = useState(1);

  // the staff must be a staff member of THIS workspace, otherwise nothing is requested
  const member = staff?.find((s) => s.id === userId);

  // workspaceId + userId: the API only returns links of this workspace created by this staff
  const query = (extra: Record<string, string>) =>
    new URLSearchParams({
      workspaceId: workspaceId as string,
      userId,
      showArchived: "true",
      ...extra,
    }).toString();

  const { data: links, isLoading: linksLoading } = useSWR<StaffLink[]>(
    workspaceId && member
      ? `/api/links?${query({ page: String(page), pageSize: String(PAGE_SIZE), sortBy: "createdAt" })}`
      : null,
    fetcher,
    { keepPreviousData: true },
  );

  if (!workspaceLoading && role && role !== "owner") {
    return (
      <p className="text-sm text-neutral-500">
        Only the workspace owner can view Staff Links.
      </p>
    );
  }

  if (staffLoading || workspaceLoading || !staff) {
    return (
      <div className="h-40 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50" />
    );
  }

  if (!member) {
    return (
      <p className="text-sm text-neutral-500">
        This staff account was not found in this workspace.
      </p>
    );
  }

  const totalPages = Math.max(1, Math.ceil(member.linkCount / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <UserAvatar user={member} className="size-10" />
        <div className="min-w-0 grow">
          <p className="truncate text-sm font-medium text-neutral-900">
            {member.name || member.email}
          </p>
          <p className="truncate text-xs text-neutral-500">{member.email}</p>
        </div>
        <div className="text-right text-xs text-neutral-500">
          <p className="text-base font-semibold text-neutral-900">
            {nFormatter(member.linkCount, { full: true })}{" "}
            {member.linkCount === 1 ? "link" : "links"}
          </p>
          <p>{nFormatter(member.totalClicks)} clicks</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        {linksLoading && !links ? (
          <div className="h-32 animate-pulse bg-neutral-50" />
        ) : links && links.length > 0 ? (
          <ul className="divide-y divide-neutral-200">
            {links.map((link) => (
              <li
                key={link.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0">
                  <a
                    href={link.shortLink}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-sm font-medium text-neutral-900 hover:underline"
                  >
                    {link.shortLink.replace(/^https?:\/\//, "")}
                  </a>
                  {link.archived && (
                    <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs text-neutral-500">
                      Archived
                    </span>
                  )}
                  <p className="truncate text-xs text-neutral-500">
                    {link.url}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-neutral-500">
                  <p>{nFormatter(link.clicks)} clicks</p>
                  <p>{timeAgo(new Date(link.createdAt))}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-8 text-center text-sm text-neutral-500">
            This staff hasn't created any links in this workspace yet.
          </p>
        )}
      </div>

      {member.linkCount > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-neutral-600">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-md border border-neutral-300 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-neutral-300 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
