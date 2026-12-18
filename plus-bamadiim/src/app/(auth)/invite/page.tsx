import { verifyToken, inviteFingerprint } from "@/lib/tokens";
import { db } from "@/lib/db";
import { InviteForm } from "./invite-form";

export const metadata = { title: "הגדרת סיסמה", robots: { index: false } };

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const data = verifyToken<{ uid: string; purpose: string; fp: string }>(token);
  const found = data?.purpose === "invite" ? await db.user.findUnique({ where: { id: data.uid }, select: { firstName: true, passwordHash: true } }) : null;
  const user = found && inviteFingerprint(found.passwordHash) === data?.fp ? found : null;
  if (!user) return <><h1 className="font-display text-2xl font-bold">הקישור אינו תקף</h1><p className="mt-2 text-sm text-muted-foreground">ייתכן שפג תוקפו. בקשו קישור חדש מהצוות.</p></>;
  return (
    <>
      <h1 className="font-display text-3xl font-bold">שלום {user.firstName} 👋</h1>
      <p className="mt-2 text-sm text-muted-foreground">בחרו סיסמה כדי להשלים את ההצטרפות.</p>
      <InviteForm token={token} />
    </>
  );
}
