/**
 * FEATURE: Root layout
 * WHAT: Fonts (Instrument Sans for UI, Instrument Serif for big headlines, JetBrains Mono for figures), theme
 *       (next-themes on data-theme, light by default; dark only after the toggle; no flash), toasts, and the
 *       client app context (who is signed in, header counts, feature flags).
 */
import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { ConceptNotice } from "@/components/concept-notice";
import { AppProvider } from "@/components/app-context";
import { QueryProvider } from "@/components/query-provider";
import { BagProvider } from "@/features/bag/bag-context";
import { NavProgress } from "@/components/ui/nav-progress";
import { getViewer } from "@/lib/auth/session";
import { userChannel } from "@/lib/auth/ticket";
import { googleEnabled } from "@/lib/auth";
import { getCounts } from "@/features/shell/queries";
import "./globals.css";

// Instrument Sans for the interface, Instrument Serif for large headlines only,
// JetBrains Mono for prices, counts and pickup tags.
const ui = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ui",
  display: "swap",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-serif",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.i-bay.store"),
  // Resolved against each page's own path, so filter and sort links never count as duplicates.
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: "i-bay", locale: "en_IN", url: "./" },
  twitter: { card: "summary_large_image" },
  title: { default: "i-bay · IIM Indore campus marketplace", template: "%s · i-bay" },
  description: "Buy, rent, bid and grab food drops from people in your own hostel. Only for @iimidr.ac.in accounts.",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "i-bay",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F6F4EF",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const counts = await getCounts(viewer);
  const flags = {
    google: googleEnabled,
    captchaOff: process.env.CAPTCHA_PROVIDER === "off",
  };
  return (
    <html lang="en" className={`${ui.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <NavProgress />
        <ThemeProvider attribute="data-theme" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <QueryProvider>
          <AppProvider
            viewer={
              viewer && {
                id: viewer.id,
                name: viewer.name,
                email: viewer.email,
                hostel: viewer.hostel,
                room: viewer.room,
                avatarUrl: viewer.avatarUrl,
                avatarColor: viewer.avatarColor,
                plume: viewer.plume,
                ratedDeals: viewer.ratedDeals,
                role: viewer.role,
                onboarded: viewer.onboarded,
                channel: userChannel(viewer.id),
              }
            }
            counts={counts}
            flags={flags}
          >
            <BagProvider>{children}</BagProvider>
            <ConceptNotice />
            <Toaster position="bottom-center" toastOptions={{ className: "ibay-toast", duration: 4000 }} />
          </AppProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
