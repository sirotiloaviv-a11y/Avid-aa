import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", {
  variants: {
    variant: {
      default: "bg-olive-100 text-olive-600 dark:bg-olive-700 dark:text-olive-100",
      success: "bg-success/15 text-green-700 dark:text-green-400",
      warning: "bg-warning/15 text-amber-700 dark:text-amber-400",
      danger: "bg-danger/15 text-red-700 dark:text-red-400",
      muted: "bg-secondary text-muted-foreground",
      outline: "border",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
