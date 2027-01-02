import type { MetadataRoute } from "next";
import { KM_PATH, SITE_URL } from "@/lib/site";

/** The welcome page, in English and in Khmer: everything else opens after signing in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const languages = { en: SITE_URL, km: `${SITE_URL}${KM_PATH}` };
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1, alternates: { languages } },
    { url: `${SITE_URL}${KM_PATH}`, changeFrequency: "weekly", priority: 1, alternates: { languages } },
  ];
}
