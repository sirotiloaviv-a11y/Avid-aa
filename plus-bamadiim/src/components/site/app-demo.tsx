import { Wallet, Target, GraduationCap, MessageCircle, Home } from "lucide-react";

/** Static illustration of the customer app (synthetic example values, labeled as such). */
export function AppDemo() {
  return (
    <figure className="mx-auto w-[280px]">
      <div className="rounded-[2.5rem] border-[10px] border-olive-950 bg-background text-foreground shadow-2xl">
        <div className="space-y-3 overflow-hidden rounded-[1.8rem] p-4 text-[12px]">
          <div className="flex items-center justify-between"><span className="font-semibold">היי נועה 👋</span><span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] text-green-700 dark:text-green-400">רצף 12 ימים</span></div>
          <div className="rounded-2xl bg-olive-600 p-3 text-white"><div className="text-[10px] opacity-70">נשאר לחודש הזה</div><div className="font-display text-2xl font-bold">₪1,240</div><div className="mt-2 h-1.5 rounded-full bg-white/20"><div className="h-full w-3/5 rounded-full bg-success" /></div></div>
          <div className="rounded-2xl border p-3"><div className="flex items-center gap-1.5 font-medium"><Target className="size-3.5" />טיול לדרום אמריקה</div><div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>₪9,000 מתוך ₪15,000</span><span>60%</span></div><div className="mt-1.5 h-1.5 rounded-full bg-secondary"><div className="h-full w-[60%] rounded-full bg-primary" /></div></div>
          <div className="grid grid-cols-2 gap-2"><div className="rounded-2xl border p-2.5"><GraduationCap className="size-4 text-primary" /><div className="mt-1 font-medium">עריכת וידאו</div><div className="text-[10px] text-muted-foreground">שיעור 4 מתוך 10</div></div><div className="rounded-2xl border p-2.5"><MessageCircle className="size-4 text-primary" /><div className="mt-1 font-medium">המלווה שלך</div><div className="text-[10px] text-muted-foreground">פגישה ביום ג׳</div></div></div>
          <div className="flex justify-around border-t pt-2 text-muted-foreground"><Home className="size-4 text-primary" /><Wallet className="size-4" /><GraduationCap className="size-4" /><MessageCircle className="size-4" /></div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted-foreground">הדמיה של האפליקציה. הנתונים לדוגמה בלבד.</figcaption>
    </figure>
  );
}
