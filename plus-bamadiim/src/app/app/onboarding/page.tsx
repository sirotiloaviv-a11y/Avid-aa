import { requirePage } from "@/lib/session";
import { OnboardingWizard } from "@/components/app/onboarding-wizard";

export const metadata = { title: "שאלון אפיון" };

export default async function OnboardingPage() {
  await requirePage("self.app");
  return <OnboardingWizard />;
}
