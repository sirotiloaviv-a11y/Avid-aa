import { redirect } from "next/navigation";
import Link from "next/link";
import { requirePage } from "@/lib/session";
import { BottomNav, RegisterSW } from "@/components/app/bottom-nav";
import { LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationCenter } from "@/components/shell/notification-center";
import { Avatar } from "@/components/ui/misc";

export const metadata = { title: { default: "האפליקציה שלי", template: "%s | פלוס במדים" } };

export default async function CustomerAppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  if (user.role !== "CUSTOMER") redirect("/dashboard");
  return (
    <div className="min-h-dvh pb-24">
      <RegisterSW />
      <header className="glass sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-14 max-w-lg items-center gap-2 px-4">
          <Link href="/app" aria-label="בית"><LogoMark className="size-8" /></Link>
          <span className="font-display font-bold">פלוס במדים</span>
          <div className="mr-auto flex items-center">
            <ThemeToggle />
            <NotificationCenter userId={user.id} />
            <Link href="/app/profile" aria-label="פרופיל"><Avatar src={user.avatarUrl} first={user.firstName} last={user.lastName} className="size-8" /></Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-lg px-4 py-5">{children}</main>
      <BottomNav />
    </div>
  );
}
