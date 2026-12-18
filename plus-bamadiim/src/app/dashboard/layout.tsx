import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { NAV } from "@/components/shell/nav";
import { requirePage } from "@/lib/session";
import { isStaff } from "@/lib/rbac";
import { logoutAction } from "@/lib/actions/auth";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  if (!isStaff(user.role)) redirect("/app");
  const items = NAV.filter((i) => i.perms.some((p) => user.permissions.has(p)));
  return (
    <div className="bg-grid">
      <AppShell user={{ id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, avatarUrl: user.avatarUrl, roleLabel: user.roleLabel }} items={items} logout={logoutAction}>
        {children}
      </AppShell>
    </div>
  );
}
