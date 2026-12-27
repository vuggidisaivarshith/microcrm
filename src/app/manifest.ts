import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PocketDesk — Micro-CRM for Local Businesses",
    short_name: "PocketDesk",
    description:
      "Clean, mobile-first CRM for automated WhatsApp/SMS follow-ups, booking schedules, and invoice reminders.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f9fa",
    theme_color: "#0f766e",
    orientation: "portrait",
    icons: [
      {
        src: "/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
