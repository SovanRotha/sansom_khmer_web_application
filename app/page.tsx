import { Dashboard } from "./components/dashboard";
import { QUESTIONS } from "./components/landing/content";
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
        "Rental rooms: rent bills with water and electricity, payment QR and receipts",
        "Record rent payments from Telegram or a forwarded ABA message",
        "Late rent alerts on Telegram",
        "Property costs, profit and a year report for Excel",
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#questions`,
      mainEntity: QUESTIONS.flatMap((question) => [
        { "@type": "Question", inLanguage: "en", name: question.en, acceptedAnswer: { "@type": "Answer", text: question.answerEn } },
        { "@type": "Question", inLanguage: "km", name: question.km, acceptedAnswer: { "@type": "Answer", text: question.answerKm } },
      ]),
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <Dashboard />
    </>
  );
}
