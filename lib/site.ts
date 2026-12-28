/** The public website, used for canonical links, the sitemap and link previews. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://sansom-khmer-web-application.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Sansom";

/** Khmer first: most people look for a money app in Khmer. */
export const SITE_TITLE = "Sansom សន្សំ: Khmer money app to track spending and save, in riel and dollars";

export const SITE_DESCRIPTION =
  "សន្សំ ជាកម្មវិធីកត់ត្រាចំណាយ និងសន្សំលុយ ជាភាសាខ្មែរ។ Sansom (សន្សំ, “to save”) tracks your spending in Cambodian riel and US dollars, turns savings goals into a step-by-step plan, keeps budgets and bill reminders, reads receipts and bank statements, records spending from Telegram, and sends daily AI money tips.";
