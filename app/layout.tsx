import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Kantumruy_Pro, Nunito } from "next/font/google";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { languageScript } from "@/lib/language";
import { DEFAULT_THEME, themeScript } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** The rounder, friendlier letters of the "sweet" theme. */
const nunito = Nunito({
  variable: "--font-rounded",
  subsets: ["latin"],
});

/** For Khmer text, which Geist does not cover. */
const kantumruy = Kantumruy_Pro({
  variable: "--font-khmer",
  subsets: ["khmer"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: "finance",
  keywords: [
    "Sansom",
    "សន្សំ",
    "budget app Cambodia",
    "expense tracker",
    "riel and dollar",
    "KHR USD",
    "savings goal planner",
    "money manager",
    "bill reminders",
    "personal finance Cambodia",
    "Khmer money app",
    "កម្មវិធីកត់ត្រាចំណាយ",
    "កម្មវិធីសន្សំលុយ",
    "គ្រប់គ្រងលុយ",
    "Telegram expense tracker",
  ],
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_US",
    alternateLocale: ["km_KH"],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  formatDetection: { telephone: false, email: false, address: false },
  // The codes Google Search Console and Bing Webmaster Tools give. They are public: anyone can read them in the page.
  // An environment variable on Vercel replaces them.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || "IB2Tux32m2IlKe0otXdREG1ffyfyy_xIxT8TulcuK4U",
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff5fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0f121b" },
  ],
};

/** Marks a browser that has signed in before, so it waits for the dashboard instead of showing the welcome page. */
const sessionScript = `try{if(localStorage.getItem("sansom_auth_token")||sessionStorage.getItem("sansom_auth_token"))document.documentElement.dataset.session="1"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${kantumruy.variable} ${nunito.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: languageScript }} />
        <script dangerouslySetInnerHTML={{ __html: sessionScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
