import { requirePage } from "@/lib/session";
import { listConversations } from "@/lib/chat";
import { PageHeader } from "@/components/dash/page-header";
import { ChatPanel } from "@/components/chat/chat-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "צ'אט" };

export default async function StaffChat({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requirePage("chat.use");
  const { c } = await searchParams;
  const conversations = await listConversations(user.id);
  return (
    <div>
      <PageHeader title="צ'אט" description="שיחות עם לקוחות וצוות · זמן אמת" />
      <ChatPanel meId={user.id} initialId={conversations.some((x) => x.id === c) ? c : undefined} conversations={conversations.map((x) => ({ ...x, others: x.others.map((o) => ({ id: o.id, firstName: o.firstName, lastName: o.lastName, avatarUrl: o.avatarUrl })) }))} />
    </div>
  );
}
