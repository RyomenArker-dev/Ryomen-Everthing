import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MobileTabBar } from "@/components/layout/NavLinks";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { ToastProvider } from "@/components/ui/Toast";
import { APP_NAME, TAGLINE } from "@/lib/constants";
import { appUrl } from "@/lib/env";

const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz"] });
const sans = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(appUrl()),
    title: { default: `${APP_NAME} — ${TAGLINE}`, template: `%s · ${APP_NAME}` },
    description: "Personalised movie discovery and verified ticket-booking alerts on WhatsApp and email for cinemas in Visakhapatnam. Telugu, Hindi, English, Tamil, Malayalam and Kannada films.",
    applicationName: APP_NAME,
    keywords: ["Visakhapatnam movies", "Vizag cinemas", "ticket booking alerts", "Telugu movies", "movie recommendations", "WhatsApp movie alerts"],
    openGraph: { type: "website", siteName: APP_NAME, locale: "en_IN", title: `${APP_NAME} — ${TAGLINE}`, description: "Never miss a movie. Never miss a ticket." },
    twitter: { card: "summary_large_image" },
    alternates: { canonical: "/" },
  };
}

export const viewport: Viewport = {
  themeColor: "#0b0b0f",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${sans.variable}`}>
      <body>
        <a href="#main" className="sr-only z-[200] rounded-full bg-gold-400 px-4 py-2 font-semibold text-ink-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Skip to content
        </a>
        <ToastProvider>
          <DemoBanner />
          <SiteHeader />
          <main id="main" className="min-h-[60vh]">{children}</main>
          <SiteFooter />
          <MobileTabBar />
        </ToastProvider>
      </body>
    </html>
  );
}
