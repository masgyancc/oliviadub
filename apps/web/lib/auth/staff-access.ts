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
  /^\/api\/tags$/,
  /^\/api\/folders$/,
  /^\/api\/links\/metatags$/,
  /^\/api\/links\/exists$/,
];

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

  // single link: read / edit / delete only when the staff created it
  const linkMatch = path.match(/^\/api\/links\/([^/]+)$/);
  if (linkMatch && ["GET", "PATCH", "PUT", "DELETE"].includes(method)) {
    await assertOwnsLink({ staffUserId, workspaceId, linkId: linkMatch[1] });
    return;
  }

  // analytics: only for one of the staff's own links
  if (method === "GET" && path === "/api/analytics" && searchParams.linkId) {
    await assertOwnsLink({
      staffUserId,
      workspaceId,
      linkId: searchParams.linkId,
    });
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
