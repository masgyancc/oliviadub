import { enforceStaffAccess } from "@/lib/auth/staff-access";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { link: { findUnique } } }));

const STAFF = "user_staff";
const WORKSPACE = "ws_master";

const run = (
  method: string,
  pathname: string,
  searchParams: Record<string, string> = {},
  isApiKey = false,
) =>
  enforceStaffAccess({
    staffUserId: STAFF,
    workspaceId: WORKSPACE,
    method,
    pathname,
    searchParams,
    isApiKey,
  });

describe("staff access rules", () => {
  beforeEach(() => findUnique.mockReset());

  test("link list and count are forced to the staff's own links", async () => {
    // the client tries to ask for someone else's links
    const list = { userId: "user_owner" };
    await run("GET", "/api/links", list);
    expect(list.userId).toBe(STAFF);

    const count: Record<string, string> = {};
    await run("GET", "/api/links/count", count);
    expect(count.userId).toBe(STAFF);
  });

  test("can create links and read what the dashboard needs", async () => {
    await expect(run("POST", "/api/links")).resolves.toBeUndefined();
    for (const p of [
      "/api/workspaces/master",
      "/api/domains",
      "/api/tags",
      "/api/folders",
    ]) {
      await expect(run("GET", p)).resolves.toBeUndefined();
    }
  });

  test("can open / edit / delete only links they created in this workspace", async () => {
    findUnique.mockResolvedValue({ userId: STAFF, projectId: WORKSPACE });
    for (const m of ["GET", "PATCH", "PUT", "DELETE"]) {
      await expect(run(m, "/api/links/link_1")).resolves.toBeUndefined();
    }

    // owner's link, link of another staff, link from another workspace, missing link
    for (const row of [
      { userId: "user_owner", projectId: WORKSPACE },
      { userId: "user_other_staff", projectId: WORKSPACE },
      { userId: STAFF, projectId: "ws_other" },
      null,
    ]) {
      findUnique.mockResolvedValue(row);
      await expect(run("PATCH", "/api/links/link_x")).rejects.toThrow(
        /don't have access/,
      );
    }
  });

  test("analytics only for an own link", async () => {
    await expect(run("GET", "/api/analytics")).rejects.toThrow();

    findUnique.mockResolvedValue({ userId: "user_owner", projectId: WORKSPACE });
    await expect(
      run("GET", "/api/analytics", { linkId: "link_owner" }),
    ).rejects.toThrow();

    findUnique.mockResolvedValue({ userId: STAFF, projectId: WORKSPACE });
    await expect(
      run("GET", "/api/analytics", { linkId: "link_own" }),
    ).resolves.toBeUndefined();
  });

  test("everything else is denied, including the owner-only staff list", async () => {
    for (const [m, p] of [
      ["GET", "/api/workspaces/ws_master/staff-links"],
      ["GET", "/api/workspaces/ws_master/users"],
      ["POST", "/api/workspaces/ws_master/sub-users"],
      ["GET", "/api/workspaces/ws_master/billing"],
      ["GET", "/api/tokens"],
      ["POST", "/api/domains"],
      ["DELETE", "/api/links/bulk"],
      ["GET", "/api/events"],
      ["GET", "/api/customers"],
    ]) {
      await expect(run(m, p)).rejects.toThrow(/don't have access/);
    }
  });

  test("staff never use API keys", async () => {
    await expect(run("GET", "/api/links", {}, true)).rejects.toThrow();
  });
});
