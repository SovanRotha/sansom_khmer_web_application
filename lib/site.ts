/** The public website, used for canonical links, the sitemap and link previews. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://sansom-khmer-web-application.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Sansom";

export const SITE_TITLE = "Sansom: budget, expense and savings tracker in riel and dollars";

export const SITE_DESCRIPTION =
  "Sansom (សន្សំ, “to save”) tracks your spending in Cambodian riel and US dollars, turns savings goals into a step-by-step plan, keeps budgets and bill reminders, reads receipts and bank statements, and sends daily AI money tips.";
