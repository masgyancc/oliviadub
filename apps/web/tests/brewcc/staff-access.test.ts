import { enforceStaffAccess } from "@/lib/auth/staff-access";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { findUnique, findMany } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { link: { findUnique, findMany } },
}));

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

  test("analytics without a link filter is scoped to the staff's own links", async () => {
    findMany.mockResolvedValue([{ id: "link_a" }, { id: "link_b" }]);
    const params: Record<string, string> = {};
    await run("GET", "/api/analytics", params);
    expect(params.linkId).toBe("link_a,link_b");
    // only this workspace + this staff are queried
    expect(findMany.mock.calls[0][0].where).toEqual({
      projectId: WORKSPACE,
      userId: STAFF,
    });
  });

  test("analytics of a staff with no links is empty, never workspace-wide", async () => {
    findMany.mockResolvedValue([]);
    const params: Record<string, string> = {};
    await run("GET", "/api/analytics", params);
    expect(params.linkId).toBe("link_none");
  });

  test("analytics with an explicit link filter needs every link to be theirs", async () => {
    findMany.mockResolvedValue([{ id: "link_own" }]);
    await expect(
      run("GET", "/api/analytics", { linkId: "link_own" }),
    ).resolves.toBeUndefined();

    // asks for 2 links but only 1 is theirs
    await expect(
      run("GET", "/api/analytics", { linkId: "link_own,link_owner" }),
    ).rejects.toThrow(/don't have access/);

    // NOT IN / odd syntax is refused before touching the database
    findMany.mockClear();
    await expect(
      run("GET", "/api/analytics", { linkId: "-link_own" }),
    ).rejects.toThrow(/don't have access/);
    expect(findMany).not.toHaveBeenCalled();
  });

  test("filter counts for domains, folders and tags are readable", async () => {
    for (const p of [
      "/api/domains/count",
      "/api/folders/count",
      "/api/tags/count",
    ]) {
      await expect(run("GET", p)).resolves.toBeUndefined();
    }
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
