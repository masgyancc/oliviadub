import { DubApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";

// BrewCC: staff (sub-user) accounts only work with the links they created themselves.
// Deny by default: a staff request must match one of the rules below, anything else (members,
// billing, API keys, other people's links, workspace-wide analytics...) is rejected.

const forbidden = () =>
  new DubApiError({
    code: "forbidden",
    message: "Staff accounts don't have access to this.",
  });

// Read-only lookups the dashboard needs to render and to create links
const READ_ONLY_PATHS = [
  /^\/api\/workspaces\/[^/]+$/,
  /^\/api\/domains$/,
  /^\/api\/domains\/shared$/,
  /^\/api\/tags$/,
  /^\/api\/folders$/,
  /^\/api\/links\/metatags$/,
  /^\/api\/links\/exists$/,
  // counts the link filters show next to each domain / folder / tag
  /^\/api\/domains\/count$/,
  /^\/api\/folders\/count$/,
  /^\/api\/tags\/count$/,
];

// Tinybird gets the link ids in the query string, so keep the list short
const MAX_ANALYTICS_LINK_IDS = 200;

export async function enforceStaffAccess({
  staffUserId,
  workspaceId,
  method,
  pathname,
  searchParams,
  isApiKey,
}: {
  staffUserId: string;
  workspaceId: string;
  method: string;
  pathname: string;
  searchParams: Record<string, string>;
  isApiKey: boolean;
}) {
  // staff only use the dashboard, never API keys
  if (isApiKey) throw forbidden();

  const path = pathname.replace(/\/+$/, "");

  // list + count: always limited to the staff's own links
  if (method === "GET" && (path === "/api/links" || path === "/api/links/count")) {
    searchParams.userId = staffUserId;
    return;
  }

  if (method === "POST" && path === "/api/links") return;

  if (method === "GET" && READ_ONLY_PATHS.some((re) => re.test(path))) return;

  // link info by domain+key or linkId (used by the full-page edit view)
  if (method === "GET" && path === "/api/links/info") {
    if (searchParams.linkId) {
      await assertOwnsLink({ staffUserId, workspaceId, linkId: searchParams.linkId });
    } else if (searchParams.domain && searchParams.key) {
      await assertOwnsLinkByDomainKey({ staffUserId, workspaceId, domain: searchParams.domain, key: searchParams.key });
    } else {
      throw forbidden();
    }
    return;
  }

  // single link: read / edit / delete only when the staff created it
  const linkMatch = path.match(/^\/api\/links\/([^/]+)$/);
  if (linkMatch && ["GET", "PATCH", "PUT", "DELETE"].includes(method)) {
    await assertOwnsLink({ staffUserId, workspaceId, linkId: linkMatch[1] });
    return;
  }

  // analytics: always limited to the staff's own links
  if (method === "GET" && path === "/api/analytics") {
    if (searchParams.linkId) {
      // explicit links: every one must be theirs (no "-" prefix = NOT IN, no odd characters)
      const ids = [...new Set(searchParams.linkId.split(","))];
      if (ids.some((id) => !/^\w+$/.test(id))) throw forbidden();

      const owned = await prisma.link.findMany({
        where: { id: { in: ids }, projectId: workspaceId, userId: staffUserId },
        select: { id: true },
      });
      if (owned.length !== ids.length) throw forbidden();
    } else {
      const own = await prisma.link.findMany({
        where: { projectId: workspaceId, userId: staffUserId },
        select: { id: true },
        orderBy: { createdAt: "desc" },
        take: MAX_ANALYTICS_LINK_IDS,
      });
      // no links yet: filter on an id that can't exist so the result is empty, not workspace-wide
      searchParams.linkId = own.length
        ? own.map((l) => l.id).join(",")
        : "link_none";
    }
    return;
  }

  throw forbidden();
}

async function assertOwnsLink({
  staffUserId,
  workspaceId,
  linkId,
}: {
  staffUserId: string;
  workspaceId: string;
  linkId: string;
}) {
  const link = await prisma.link.findUnique({
    where: { id: linkId },
    select: { userId: true, projectId: true },
  });

  if (!link || link.projectId !== workspaceId || link.userId !== staffUserId) {
    throw forbidden();
  }
}

async function assertOwnsLinkByDomainKey({
  staffUserId,
  workspaceId,
  domain,
  key,
}: {
  staffUserId: string;
  workspaceId: string;
  domain: string;
  key: string;
}) {
  const link = await prisma.link.findUnique({
    where: { domain_key: { domain, key } },
    select: { userId: true, projectId: true },
  });

  if (!link || link.projectId !== workspaceId || link.userId !== staffUserId) {
    throw forbidden();
  }
}
