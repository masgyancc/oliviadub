import { PageContent } from "@/ui/layout/page-content";
import { PageWidthWrapper } from "@/ui/layout/page-width-wrapper";
import { Suspense } from "react";
import StaffLinksDetailClient from "./page-client";

export default async function StaffLinksDetailPage({
  params,
}: {
  params: Promise<{ slug: string; userId: string }>;
}) {
  const { slug } = await params;

  return (
    <PageContent title="Staff Links" titleBackHref={`/${slug}/links/staff`}>
      <PageWidthWrapper>
        <Suspense>
          <StaffLinksDetailClient />
        </Suspense>
      </PageWidthWrapper>
    </PageContent>
  );
}
