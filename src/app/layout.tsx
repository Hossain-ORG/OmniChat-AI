import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TopLoader } from "@/components/shared/top-loader";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Aialap — AI sales assistant for Messenger, Instagram & web", template: "%s · Aialap" },
  description: "AI chatbot that answers customers in Bangla, Banglish and English and books orders automatically across Messenger, Instagram and your website.",
};

export const viewport: Viewport = { themeColor: "#1f5bff" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body className="min-h-screen">
        <TopLoader />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
