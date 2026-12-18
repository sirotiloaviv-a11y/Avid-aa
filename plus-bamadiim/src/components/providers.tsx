"use client";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
      <Toaster dir="rtl" position="top-center" richColors closeButton toastOptions={{ className: "font-sans" }} />
    </ThemeProvider>
  );
}
