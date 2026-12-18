import { FitQuiz } from "@/components/site/fit-quiz";
import { PageHero } from "@/components/site/section";

export const metadata = { title: "בדיקת התאמה בחינם", description: "5 שאלות קצרות כדי למצוא את המסלול שמתאים לכם." };

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const utm = { source: sp.utm_source?.slice(0, 80), medium: sp.utm_medium?.slice(0, 80), campaign: sp.utm_campaign?.slice(0, 80) };
  return (
    <>
      <PageHero title="בדיקת התאמה בחינם" subtitle="5 שאלות קצרות, פחות מדקה." />
      <div className="mx-auto max-w-xl px-4 py-12"><FitQuiz utm={utm} /></div>
    </>
  );
}
