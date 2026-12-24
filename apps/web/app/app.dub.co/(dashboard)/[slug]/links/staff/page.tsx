import { PageContent } from "@/ui/layout/page-content";
import { PageWidthWrapper } from "@/ui/layout/page-width-wrapper";
import { Suspense } from "react";
import { AddStaffButton } from "./page-client";
import StaffLinksPageClient from "./page-client";

export default function StaffLinksPage() {
  return (
    <PageContent
      title="Staff Links"
      titleInfo={{
        title:
          "See every staff account in this workspace and the short links each of them created.",
      }}
      controls={<AddStaffButton />}
    >
      <PageWidthWrapper>
        <Suspense>
          <StaffLinksPageClient />
        </Suspense>
      </PageWidthWrapper>
    </PageContent>
  );
}
