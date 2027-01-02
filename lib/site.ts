/** The public website, used for canonical links, the sitemap and link previews. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://sansom-khmer-web-application.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Sansom";

/** The Khmer copy of the welcome page. The English one is at the root. */
export const KM_PATH = "/km";

/** Both copies of the welcome page, for hreflang links: search engines show each person the one in their language. */
export const LANGUAGE_ALTERNATES = { en: "/", km: KM_PATH, "x-default": "/" };

export const SITE_TITLE = "Sansom (សន្សំ): Khmer money app to track spending and save in riel and dollars";

export const SITE_DESCRIPTION =
  "Sansom (សន្សំ, “to save”) is a free Khmer money app for Cambodia. Track spending in riel and dollars, plan savings goals, keep budgets and bill reminders, and record spending from Telegram.";

export const SITE_TITLE_KM = "សន្សំ Sansom: កម្មវិធីកត់ត្រាចំណាយ និងសន្សំលុយ ជាភាសាខ្មែរ";

export const SITE_DESCRIPTION_KM =
  "សន្សំ ជាកម្មវិធីកត់ត្រាចំណាយ និងសន្សំលុយ ជាភាសាខ្មែរ ឥតគិតថ្លៃ។ កត់ត្រាលុយជាប្រាក់រៀល និងដុល្លារ ដាក់គោលដៅសន្សំ ថវិកាប្រចាំខែ រំលឹកវិក្កយបត្រ និងកត់ត្រាតាម Telegram។";
