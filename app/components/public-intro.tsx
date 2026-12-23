import { BrandMark } from "./brand-mark";

const features = [
  {
    title: "Riel and dollars",
    text: "Keep accounts and transactions in KHR and USD, with up-to-date exchange rates.",
    icon: "M12 3v18m5-14.5c-.8-1-2.1-1.5-4-1.5-2.2 0-4 1.2-4 3s1.8 3 4 3 4 1.2 4 3-1.8 3-4 3c-1.9 0-3.2-.5-4-1.5",
  },
  {
    title: "Savings plans",
    text: "Set a target and a date. Sansom splits it into steps you tick off as you save.",
    icon: "M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11ZM12 9v5m-2.5-2.5h5",
  },
  {
    title: "Budgets and bills",
    text: "See what is left to spend this month and get reminded before a bill is due.",
    icon: "M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20",
  },
  {
    title: "Receipts and statements",
    text: "Upload a receipt photo or a bank statement and check what Sansom found before saving.",
    icon: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  },
  {
    title: "Daily AI tips",
    text: "A short look at your spending and savings every morning, with one thing to try.",
    icon: "M4 19V5m0 14h16M8 15l3-4 3 2 5-7",
  },
  {
    title: "Telegram alerts",
    text: "Goal milestones, bill reminders and changes to your records, sent to Telegram.",
    icon: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  },
];

/** What Sansom is, for people who have not signed in yet and for search engines. Rendered on the server. */
export function PublicIntro() {
  return (
    <section aria-labelledby="public-intro-title" className="min-w-0">
      <div className="flex items-center gap-3">
        <BrandMark className="size-12" />
        <p className="leading-tight">
          <span className="block text-lg font-bold tracking-tight text-slate-950">Sansom</span>
          <span className="block text-sm font-medium text-orange-700" lang="km">សន្សំ · Personal finance</span>
        </p>
      </div>
      <h1 id="public-intro-title" className="mt-8 text-4xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-5xl">
        Save a little. <span className="text-orange-600">Watch it grow.</span>
      </h1>
      <p className="mt-4 max-w-xl text-lg leading-8 text-slate-600">
        Sansom, from the Khmer word សន្សំ, “to save”, is a budget, expense and savings tracker for people who use both riel and dollars.
      </p>
      <ul className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        {features.map((feature) => (
          <li key={feature.title} className="flex gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-100">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                <path d={feature.icon} />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-slate-900">{feature.title}</span>
              <span className="mt-0.5 block text-sm leading-6 text-slate-600">{feature.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
