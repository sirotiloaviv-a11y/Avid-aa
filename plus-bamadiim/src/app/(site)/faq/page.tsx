import Link from "next/link";
import { FaqList, faqJsonLd } from "@/components/site/faq-list";
import { PageHero, Section } from "@/components/site/section";

export const metadata = { title: "שאלות נפוצות", description: "תשובות על המסלולים, הביטול, הפרטיות, היתר עבודה ועוד." };

export default function FaqPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd()) }} />
      <PageHero title="שאלות נפוצות" />
      <Section title="כל השאלות"><FaqList /><p className="mt-6 text-sm">לא מצאתם תשובה? <Link href="/contact" className="underline">צרו קשר</Link></p></Section>
    </>
  );
}
