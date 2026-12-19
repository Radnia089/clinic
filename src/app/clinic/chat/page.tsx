import { Suspense } from "react";
import { PageHeader } from "@/components/clinic/page-header";
import { ClinicChatPanel } from "@/components/clinic/clinic-chat-panel";
import { requireStaffPage } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ClinicChatPage() {
  await requireStaffPage();

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="گفتگو"
        description="پیام خصوصی مشتریان و گروه‌ها را ببینید و جواب بدهید."
      />
      <Suspense fallback={null}>
        <ClinicChatPanel />
      </Suspense>
    </div>
  );
}
