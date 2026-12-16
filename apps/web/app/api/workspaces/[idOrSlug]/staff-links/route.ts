import { withWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

// GET /api/workspaces/[idOrSlug]/staff-links – staff accounts of this workspace with how many links
// each one created here. Owner only: staff accounts are rejected earlier by the staff access rules.
export const GET = withWorkspace(
  async ({ workspace }) => {
    // staff = accounts with a parent that are members of THIS workspace
    const members = await prisma.projectUsers.findMany({
      where: {
        projectId: workspace.id,
        user: { parentUserId: { not: null } },
      },
      select: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const staffIds = members.map(({ user }) => user.id);

    // links are matched on both workspace and creator, so links a staff made elsewhere never count
    const stats = staffIds.length
      ? await prisma.link.groupBy({
          by: ["userId"],
          where: { projectId: workspace.id, userId: { in: staffIds } },
          _count: { _all: true },
          _sum: { clicks: true },
          _max: { createdAt: true },
        })
      : [];

    const statsByUser = new Map(stats.map((s) => [s.userId, s]));

    return NextResponse.json(
      members.map(({ user }) => {
        const s = statsByUser.get(user.id);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          createdAt: user.createdAt,
          linkCount: s?._count._all ?? 0,
          totalClicks: s?._sum.clicks ?? 0,
          lastLinkAt: s?._max.createdAt ?? null,
        };
      }),
    );
  },
  {
    requiredPermissions: ["workspaces.read"],
    requiredRoles: ["owner"],
  },
);
