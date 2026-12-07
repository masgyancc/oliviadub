import { getSession } from "@/lib/auth";
import { getAnnouncementsForUser } from "@/lib/brewcc/announcements-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// GET /api/announcements – live admin notifications for the signed-in user
export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json([], { status: 401 });
  }
  return NextResponse.json(await getAnnouncementsForUser(session.user.email), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
