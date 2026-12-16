import { DubApiError } from "@/lib/api/errors";
import { createId } from "@/lib/api/create-id";
import { withWorkspace } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";
import { passwordSchema } from "@/lib/zod/schemas/auth";
import { NextResponse } from "next/server";
import * as z from "zod/v4";

// Staff (sub-user) accounts: created by a leader, log in with their own email + password
// (or Google with the same email), are members of the leader's workspace and are not billed seats.

const createSubUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email(),
  password: passwordSchema,
});

// GET /api/workspaces/[idOrSlug]/sub-users – staff accounts the current user created in this workspace
export const GET = withWorkspace(
  async ({ workspace, session }) => {
    const staff = await prisma.user.findMany({
      where: {
        parentUserId: session.user.id,
        projects: { some: { projectId: workspace.id } },
      },
      select: { id: true, name: true, email: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(staff);
  },
  {
    requiredPermissions: ["workspaces.read"],
    requiredRoles: ["owner", "member", "billing"],
  },
);

// POST /api/workspaces/[idOrSlug]/sub-users – create a staff account under the current user
export const POST = withWorkspace(
  async ({ req, workspace, session }) => {
    const { name, email, password } = createSubUserSchema.parse(
      await req.json(),
    );
    const normalizedEmail = email.trim().toLowerCase();

    const leader = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { parentUserId: true, status: true },
    });

    if (!leader) {
      throw new DubApiError({ code: "not_found", message: "User not found." });
    }

    if (leader.parentUserId) {
      throw new DubApiError({
        code: "bad_request",
        message: "Staff accounts can't create other staff accounts.",
      });
    }

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new DubApiError({
        code: "conflict",
        message: "An account with this email already exists.",
      });
    }

    const staff = await prisma.user.create({
      data: {
        id: createId({ prefix: "user_" }),
        name,
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        // the leader vouches for the staff email, so password login works right away
        emailVerified: new Date(),
        parentUserId: session.user.id,
        // without this the staff lands on onboarding and creates a workspace of their own
        defaultWorkspace: workspace.slug,
        // staff share the leader's approval status
        status: leader.status,
        notificationPreferences: { create: {} },
        projects: {
          create: {
            projectId: workspace.id,
            role: "member",
            notificationPreference: { create: {} },
          },
        },
      },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    return NextResponse.json(staff, { status: 201 });
  },
  {
    requiredPermissions: ["workspaces.write"],
  },
);

// DELETE /api/workspaces/[idOrSlug]/sub-users?userId=... – delete a staff account the current user created
export const DELETE = withWorkspace(
  async ({ searchParams, session }) => {
    const { userId } = z
      .object({ userId: z.string().min(1) })
      .parse(searchParams);

    const staff = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, parentUserId: true },
    });

    if (!staff || staff.parentUserId !== session.user.id) {
      throw new DubApiError({
        code: "not_found",
        message: "Staff account not found.",
      });
    }

    await prisma.user.delete({ where: { id: staff.id } });

    return NextResponse.json({ userId: staff.id });
  },
  {
    requiredPermissions: ["workspaces.write"],
  },
);
