import type { Metadata } from "next";
import { Dashboard } from "../components/dashboard";
import { StructuredData } from "../structured-data";
import { PageLanguageProvider } from "@/lib/i18n";
import { KM_PATH, LANGUAGE_ALTERNATES, SITE_DESCRIPTION_KM, SITE_NAME, SITE_TITLE_KM } from "@/lib/site";

/** The share picture the English page gets from app/opengraph-image.png, named here because this page sets its own openGraph. */
const SHARE_IMAGE = {
  url: "/opengraph-image.png",
  width: 1200,
  height: 630,
  alt: "សន្សំ Sansom: សន្សំបន្តិចម្ដងៗ មើលវាកើនឡើង។ ថវិកា គោលដៅសន្សំ និងរំលឹកវិក្កយបត្រ ជាប្រាក់រៀល និងដុល្លារ។",
};

/** The welcome page in Khmer, written in Khmer on the server, for people who search in Khmer. */
export const metadata: Metadata = {
  title: { absolute: SITE_TITLE_KM },
  description: SITE_DESCRIPTION_KM,
  alternates: { canonical: KM_PATH, languages: LANGUAGE_ALTERNATES },
  openGraph: {
    type: "website",
    url: KM_PATH,
    siteName: SITE_NAME,
    title: SITE_TITLE_KM,
    description: SITE_DESCRIPTION_KM,
    locale: "km_KH",
    alternateLocale: ["en_US"],
    images: [SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE_KM, description: SITE_DESCRIPTION_KM, images: [{ ...SHARE_IMAGE, url: "/twitter-image.png" }] },
};

export default function KhmerHome() {
  return (
    <PageLanguageProvider language="km">
      <StructuredData language="km" />
      <Dashboard />
    </PageLanguageProvider>
  );
}
