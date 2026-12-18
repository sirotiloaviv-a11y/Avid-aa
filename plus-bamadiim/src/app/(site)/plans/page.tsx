import { publicPlans } from "@/lib/public-plans";
import { PlanCards } from "@/components/site/plan-cards";
import { ComparisonTable } from "@/components/site/comparison-table";
import { PageHero, Section } from "@/components/site/section";
import { FaqList } from "@/components/site/faq-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "מסלולים ומחירים", description: "שלושה מסלולים חודשיים: פלוס בחיסכון, פלוס בהכנסה ופלוס פרימיום. ביטול בכל עת." };

export default async function PlansPage() {
  const plans = await publicPlans();
  return (
    <>
      <PageHero title="מסלולים ומחירים" subtitle="מנוי חודשי, בלי התחייבות. אפשר לשדרג, להשהות או לבטל בכל עת מתוך האפליקציה." />
      <Section title="בחרו מסלול"><PlanCards plans={plans} /></Section>
      <Section title="השוואה מלאה" muted><ComparisonTable plans={plans} /></Section>
      <Section title="שאלות על המנוי"><FaqList limit={6} /></Section>
    </>
  );
}
