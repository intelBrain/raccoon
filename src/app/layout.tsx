import type { Metadata } from "next";
import { Geist, Geist_Mono, JetBrains_Mono, Open_Sans } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";
import { HelpChatLoader } from "@/components/help-chat-loader";
import { SiteFooter } from "@/components/site-footer";
import { ClickTrace } from "@/components/click-trace";
import { CookieConsent } from "@/components/cookie-consent";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Raccoon — Get real project work done",
  description: "Get real project work done. Build verified skills and get paid. Post a project, apply in one click, and keep jobs on the same platform.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/raccoon-icon.png", type: "image/png", sizes: "512x512" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${jetBrainsMono.variable} ${openSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem("nexus-theme")==="dark"?"dark":"light"}catch{document.documentElement.dataset.theme="light"}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <Nav />
        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</div>
        <SiteFooter />
        <CookieConsent />
        <HelpChatLoader />
        <ClickTrace />
      </body>
    </html>
  );
}
