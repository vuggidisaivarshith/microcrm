import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CRMProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "PocketDesk — Micro-CRM for Local Businesses",
  description:
    "Mobile-first CRM focused on WhatsApp/SMS follow-ups, booking schedules, and invoice reminders.",
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#f8f9fa] text-gray-900 flex flex-col">
        <CRMProvider>{children}</CRMProvider>
      </body>
    </html>
  );
}
