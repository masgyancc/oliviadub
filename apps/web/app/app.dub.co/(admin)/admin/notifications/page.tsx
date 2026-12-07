import { getAnnouncements } from "@/lib/brewcc/announcements-server";
import { NotificationsManager } from "./notifications-manager";

export const dynamic = "force-dynamic";

export default async function AdminNotificationsPage() {
  const announcements = await getAnnouncements();

  return (
    <div>
      <h1 className="text-xl font-semibold text-neutral-900">Notifications</h1>
      <p className="mt-1 max-w-3xl text-sm text-neutral-500">
        Messages shown to users on their dashboard as a pop-up card in the
        bottom-right corner. Users see a notification until they close it.
        Leave the audience empty to send it to every user. Changes reach open
        dashboards within a few minutes.
      </p>
      <NotificationsManager announcements={announcements} />
    </div>
  );
}
