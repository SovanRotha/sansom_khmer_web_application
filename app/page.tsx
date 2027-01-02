import type { Metadata } from "next";
import { Dashboard } from "./components/dashboard";
import { StructuredData } from "./structured-data";
import { LANGUAGE_ALTERNATES } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: LANGUAGE_ALTERNATES },
};

export default function Home() {
  return (
    <>
      <StructuredData language="en" />
      <Dashboard />
    </>
  );
}
