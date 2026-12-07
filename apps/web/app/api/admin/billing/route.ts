import { getSession } from "@/lib/auth";
import { getUserAccess, isMasterAdmin } from "@/lib/auth/platform-access";
import {
  AppUsage,
  computeBill,
  monthCostsSchema,
  monthSchema,
} from "@/lib/brewcc/billing";
import {
  currentBillingApp,
  getCosts,
  getLocalUsage,
  getPeerUsage,
  saveCosts,
} from "@/lib/brewcc/billing-server";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import * as z from "zod/v4";

export const maxDuration = 60;

async function requireMasterAdmin() {
  const session = await getSession();
  if (!session?.user?.id) return null;
  return isMasterAdmin(await getUserAccess(session.user.id)) ? session : null;
}

// the viewing admin's own private aliases (Admin → Users), keyed by lowercase email
async function getAliasesByEmail(adminId: string, emails: string[]) {
  if (!emails.length) return {};
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const aliases = await prisma.adminUserAlias.findMany({
    where: { adminId, userId: { in: users.map((u) => u.id) } },
    select: { userId: true, alias: true },
  });
  const aliasOf = new Map(aliases.map((a) => [a.userId, a.alias]));
  const out: Record<string, string> = {};
  for (const u of users) {
    const alias = aliasOf.get(u.id);
    if (u.email && alias) out[u.email.toLowerCase()] = alias;
  }
  return out;
}

const forbidden = () =>
  NextResponse.json({ error: { message: "Not found." } }, { status: 404 });

// GET /api/admin/billing?month=2026-11 – the shared BrewCC + BrewAds bill (master admins)
export async function GET(req: Request) {
  const session = await requireMasterAdmin();
  if (!session) return forbidden();

  const parsed = monthSchema.safeParse(
    new URL(req.url).searchParams.get("month"),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: { message: "Invalid month." } },
      { status: 400 },
    );
  }
  const month = parsed.data;

  const [costs, local, peer] = await Promise.all([
    getCosts(month),
    getLocalUsage(month).then(
      (usage) => ({ usage, error: null }),
      (e: Error) => ({ usage: null, error: e.message }),
    ),
    getPeerUsage(month).then(
      (usage) => ({ usage, error: null }),
      (e: Error) => ({ usage: null, error: e.message }),
    ),
  ]);

  const usages = [local.usage, peer.usage].filter(Boolean) as AppUsage[];
  const bill = computeBill(costs.costs, usages);

  return NextResponse.json({
    month,
    app: currentBillingApp(),
    ...costs,
    bill,
    aliases: await getAliasesByEmail(
      session.user.id,
      bill.users.map((u) => u.email),
    ),
    errors: { local: local.error, peer: peer.error },
  });
}

const putSchema = z.object({ month: monthSchema, costs: monthCostsSchema });

// PUT /api/admin/billing – save the month's costs here and in the other app
export async function PUT(req: Request) {
  const session = await requireMasterAdmin();
  if (!session) return forbidden();

  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { message: "Invalid costs." } },
      { status: 400 },
    );
  }
  const result = await saveCosts(
    parsed.data.month,
    parsed.data.costs,
    session.user.id,
  );
  return NextResponse.json(result);
}
