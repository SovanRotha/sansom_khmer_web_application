import { QUESTIONS } from "./components/landing/content";
import { KM_PATH, SITE_DESCRIPTION, SITE_DESCRIPTION_KM, SITE_NAME, SITE_URL } from "@/lib/site";
import type { Language } from "@/lib/i18n";

const FEATURES = [
  "Accounts and transactions in Cambodian riel and US dollars",
  "Record spending by sending a Telegram message",
  "Daily recording streak",
  "Khmer and English",
  "Savings goals with a step-by-step saving plan",
  "Monthly budgets and bill reminders",
  "Receipt and bank statement upload",
  "Daily AI money tips",
  "Telegram notifications",
  "Rental rooms: rent bills with water and electricity, payment QR and receipts",
  "Record rent payments from Telegram or a forwarded ABA message",
  "Late rent alerts on Telegram",
  "Property costs, profit and a year report for Excel",
];

/** Tells search engines what Sansom is, in the language of the page it is on. Questions match the ones on that page. */
function structuredData(language: Language) {
  const url = language === "km" ? `${SITE_URL}${KM_PATH}` : SITE_URL;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        alternateName: ["Sansom Finance", "សន្សំ"],
        inLanguage: ["en", "km"],
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: SITE_NAME,
        alternateName: ["សន្សំ", "Sansom app", "Sansom Khmer money app"],
        inLanguage: ["km", "en"],
        url: SITE_URL,
        description: language === "km" ? SITE_DESCRIPTION_KM : SITE_DESCRIPTION,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        image: `${SITE_URL}/icon-512.png`,
        // The Free plan on the welcome page.
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: FEATURES,
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#questions`,
        url,
        inLanguage: language,
        mainEntity: QUESTIONS.map((question) => ({
          "@type": "Question",
          name: language === "km" ? question.km : question.en,
          acceptedAnswer: { "@type": "Answer", text: language === "km" ? question.answerKm : question.answerEn },
        })),
      },
    ],
  };
}

export function StructuredData({ language }: { language: Language }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(language)).replace(/</g, "\\u003c") }} />;
}
