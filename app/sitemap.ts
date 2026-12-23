import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The website is one page: everything else opens after signing in. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL, changeFrequency: "weekly", priority: 1 }];
}
