import { Dashboard } from "./components/dashboard";
import { PublicAbout } from "./components/public-about";
import { PublicIntro } from "./components/public-intro";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/** Tells search engines what Sansom is. */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      alternateName: ["Sansom Finance", "សន្សំ"],
      inLanguage: ["km", "en"],
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      alternateName: ["សន្សំ", "Sansom app", "Sansom Khmer money app"],
      inLanguage: ["km", "en"],
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      image: `${SITE_URL}/icon-512.png`,
      featureList: [
        "Accounts and transactions in Cambodian riel and US dollars",
        "Record spending by sending a Telegram message",
        "Daily recording streak",
        "Khmer and English",
        "Savings goals with a step-by-step saving plan",
        "Monthly budgets and bill reminders",
        "Receipt and bank statement upload",
        "Daily AI money tips",
        "Telegram notifications",
      ],
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <Dashboard intro={<PublicIntro />} about={<PublicAbout />} />
    </>
  );
}
