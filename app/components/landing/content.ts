import type { IconName } from "../line-icons";

/**
 * Every word and list on the welcome page, in one place.
 * The English text is also the key for the Khmer in lib/i18n-km.ts: change both together.
 */

/** The colours cards take in the pink theme (see data-tint in globals.css). */
export type Tint = "pink" | "lilac" | "mint" | "sky" | "peach" | "lemon";

export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#rentals", label: "Rentals" },
  { href: "#telegram", label: "Telegram" },
  { href: "#guide", label: "How it works" },
  { href: "#pricing", label: "Pricing" },
  { href: "#questions", label: "Questions" },
] as const;

export const HERO = {
  badge: "Made in Khmer, for Cambodia",
  title: "Save a little.",
  titleAccent: "Watch it grow.",
  text: "Sansom keeps your riel and dollars in one place. Record spending in seconds, plan your savings, and run the rooms you rent out, in Khmer or English.",
  primary: "Start free",
  secondary: "See how it works",
  note: "Free to sign up. No bank password needed.",
  points: ["Riel & dollars", "Telegram", "Khmer & English"],
} as const;

export const AUDIENCES: { icon: IconName; tint: Tint; title: string; text: string; points: string[]; href: string; link: string }[] = [
  {
    icon: "wallet",
    tint: "peach",
    title: "Your own money",
    text: "Know where every riel goes, and put a little aside each week.",
    points: ["Spending and income in riel and dollars", "Budgets, bills and savings goals", "A money tip every morning"],
    href: "#features",
    link: "See money features",
  },
  {
    icon: "home",
    tint: "mint",
    title: "Rooms you rent out",
    text: "Bill every tenant on time and see what each room really earns.",
    points: ["Rent bills with water and electricity", "Part payments and late alerts", "Costs, profit and a year report"],
    href: "#rentals",
    link: "See rental features",
  },
];

export const MONEY_FEATURES: { icon: IconName; tint: Tint; title: string; text: string }[] = [
  { icon: "swap", tint: "peach", title: "Riel & dollars together", text: "Each account keeps its own currency. Sansom converts them to show one total." },
  { icon: "wallet", tint: "sky", title: "All your accounts", text: "Cash, ABA, ACLEDA, Wing: add each account and see every balance in one place." },
  { icon: "list", tint: "lilac", title: "Record in seconds", text: "Add spending or income with a category. Income shows green, spending red." },
  { icon: "pie", tint: "pink", title: "Budgets that warn you", text: "Set a limit for food or transport and see how much is left this month." },
  { icon: "bell", tint: "lemon", title: "Bill reminders", text: "Internet, phone, school fees: get a reminder before each due date." },
  { icon: "target", tint: "mint", title: "Savings goals with a plan", text: "Pick a goal and a date. Sansom works out how much to put aside each week." },
  { icon: "upload", tint: "sky", title: "Receipts & statements", text: "Upload a receipt or a bank statement. Check the lines, then record them all at once." },
  { icon: "sparkles", tint: "lilac", title: "Daily AI tips", text: "One short money idea each morning, based on how you really spend." },
  { icon: "flame", tint: "peach", title: "Recording streak", text: "Record something every day and watch your streak grow. Small habits add up." },
  { icon: "chart", tint: "mint", title: "Charts that explain", text: "See money in and out each month, and which categories take the most." },
  { icon: "language", tint: "pink", title: "Khmer or English", text: "The whole app works in both languages. Switch any time with one tap." },
  { icon: "edit", tint: "lemon", title: "Light, dark or pink", text: "Pick the look you like. Sansom works on your phone and your computer." },
];

export const RENTAL_STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "home", title: "Add your rooms", text: "Each property, its rooms, tenants and monthly rent." },
  { icon: "gauge", title: "Read the meters", text: "Type the water and electricity numbers. Sansom works out the charge." },
  { icon: "qr", title: "Send the bill", text: "A bill picture with your payment QR, ready to send on Telegram." },
  { icon: "check", title: "Record what was paid", text: "Full or part payments. Sansom keeps track of what is still owed." },
  { icon: "receipt", title: "Send a receipt", text: "A receipt picture for the tenant the moment a payment is recorded." },
  { icon: "trend", title: "See your profit", text: "Rent in, costs out, profit for every month, room and property." },
];

export const RENTAL_POINTS = [
  "Late alerts on the due day, then after 1, 3, 7, 14 and 30 days",
  "Costs like electricity, repairs and tax, taken from your account",
  "A year report you can download for Excel",
];

export const TELEGRAM = {
  title: "Just send a message",
  text: "Connect the Sansom bot once. Then record spending, rent and get alerts without opening the app.",
  points: [
    { icon: "send" as IconName, title: "Record spending", text: "Send “coffee 2.5” or “taxi 10000៛”. Send /undo to take it back." },
    { icon: "home" as IconName, title: "Record rent", text: "Send “Room 3 paid 50”, or forward the ABA payment message." },
    { icon: "bell" as IconName, title: "Get alerts", text: "Bills due, rent late, budgets running out: straight to your chat." },
  ],
};

/** The chat on the Telegram demo, played one message at a time. */
export const CHAT: { from: "me" | "bot"; text: string; detail?: string; button?: string }[] = [
  { from: "me", text: "coffee 2.5" },
  { from: "bot", text: "✅ Recorded $2.50 · Food & drink", detail: "From Cash · today" },
  { from: "me", text: "Room 3 paid 50" },
  { from: "bot", text: "🧾 Receipt for Room 3", detail: "Paid $50.00 · still owed $75.00" },
  { from: "bot", text: "⏰ Room 4 rent is 3 days late", detail: "Owes $120.00", button: "✅ Paid in full $120.00" },
];

export const GUIDE_STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "send", title: "Sign up free", text: "Use your email. It takes under a minute, and no bank password is ever asked." },
  { icon: "wallet", title: "Add your accounts", text: "Cash, ABA, ACLEDA: add each with its currency and today’s balance." },
  { icon: "list", title: "Record your day", text: "Add spending in the app or send it to the Telegram bot." },
  { icon: "target", title: "Save with a plan", text: "Set a goal. Sansom tells you how much to save each week and cheers you on." },
];

export const SAFETY: { icon: IconName; title: string; text: string }[] = [
  { icon: "lock", title: "No bank password", text: "Sansom never connects to your bank. You choose what goes in." },
  { icon: "shield", title: "Your data is yours", text: "Only you can see your accounts, rooms and tenants." },
  { icon: "check", title: "You check first", text: "Uploaded receipts and statements wait for you before anything is recorded." },
];

export const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "forever",
    text: "Everything in Sansom today.",
    cta: "Start free",
    features: [
      "Accounts in riel and dollars",
      "Budgets, bills and savings plans",
      "Receipt and statement upload",
      "Telegram recording and alerts",
      "Rentals: bills, receipts and reports",
      "Khmer and English",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "Coming soon",
    period: "",
    text: "For landlords and small businesses with more to manage.",
    cta: "Start free today",
    features: [
      "Everything in Free",
      "More properties and rooms",
      "Deeper reports and exports",
      "New features first",
      "Help when you need it",
    ],
  },
] as const;

export const PRICING_NOTE = "Every feature is free while Sansom grows. Pro will be optional, and we will tell you before anything changes.";

/**
 * Shown in both languages, so search engines find the page in Khmer and English.
 * The page also lists these for Google as questions and answers.
 */
export const QUESTIONS = [
  {
    km: "តើ សន្សំ ជាអ្វី?",
    en: "What is Sansom?",
    answerKm: "សន្សំ ជាកម្មវិធីកត់ត្រាចំណាយ និងសន្សំលុយ ជាភាសាខ្មែរ សម្រាប់អ្នកនៅកម្ពុជា ដែលប្រើទាំងប្រាក់រៀល និងដុល្លារ។",
    answerEn: "Sansom is a Khmer money app for tracking spending and saving, made for people in Cambodia who use both riel and dollars.",
  },
  {
    km: "តើប្រើប្រាស់ជាភាសាខ្មែរបានទេ?",
    en: "Can I use it in Khmer?",
    answerKm: "បាន។ កម្មវិធីទាំងមូលមានជាភាសាខ្មែរ និងភាសាអង់គ្លេស។ ចុចប៊ូតុង ខ្មែរ នៅខាងលើ ដើម្បីប្ដូរ។",
    answerEn: "Yes. The whole app is in Khmer and English. Use the ខ្មែរ button at the top to switch.",
  },
  {
    km: "តើកត់ត្រាតាម Telegram យ៉ាងដូចម្ដេច?",
    en: "How do I record from Telegram?",
    answerKm: "ភ្ជាប់ Telegram នៅទំព័រ ការជូនដំណឹង ហើយផ្ញើសារដូចជា “កាហ្វេ 2.5” ឬ “ឡាន 10000៛”។ ផ្ញើ /undo ដើម្បីលុបអ្វីដែលទើបកត់ត្រា។",
    answerEn: "Connect Telegram on the Notifications page, then send a message such as “coffee 2.5” or “taxi 10000៛”. Send /undo to remove the last one.",
  },
  {
    km: "តើ សន្សំ ជួយគ្រប់គ្រងបន្ទប់ជួលបានទេ?",
    en: "Can Sansom manage rooms I rent out?",
    answerKm: "បាន។ បញ្ចូលបន្ទប់ អ្នកជួល និងថ្លៃជួល។ សន្សំ គណនាទឹក ភ្លើង ធ្វើវិក្កយបត្រមាន QR កត់ត្រាការបង់ប្រាក់ ផ្ញើបង្កាន់ដៃ និងរំលឹកពេលបង់យឺត។",
    answerEn: "Yes. Add your rooms, tenants and rent. Sansom works out water and electricity, makes a bill with your QR, records payments, sends receipts and alerts you when rent is late.",
  },
  {
    km: "តើប្រើបានទាំងប្រាក់រៀល និងដុល្លារទេ?",
    en: "Does it work with riel and dollars?",
    answerKm: "បាន។ គណនីនីមួយៗមានរូបិយប័ណ្ណរបស់វា ហើយ សន្សំ ប្ដូររៀល និងដុល្លារ ដើម្បីបង្ហាញសមតុល្យសរុប។",
    answerEn: "Yes. Each account keeps its own currency, and Sansom converts between riel and dollars to show your total balance.",
  },
  {
    km: "តើ សន្សំ ភ្ជាប់ជាមួយគណនីធនាគាររបស់ខ្ញុំទេ?",
    en: "Does Sansom connect to my bank?",
    answerKm: "ទេ។ សន្សំ មិនសុំពាក្យសម្ងាត់ធនាគាររបស់អ្នកទេ។ អ្នកអាចបញ្ចូល statement ឬវិក្កយបត្រ ដោយខ្លួនឯង ហើយពិនិត្យមុនពេលកត់ត្រា។",
    answerEn: "No. Sansom never asks for your bank password. You can upload a statement or receipt yourself and check it before anything is recorded.",
  },
  {
    km: "តើចុះឈ្មោះ ត្រូវបង់លុយទេ?",
    en: "Does it cost anything to sign up?",
    answerKm: "ទេ។ ការចុះឈ្មោះ គឺឥតគិតថ្លៃ ហើយមុខងារទាំងអស់ឥតគិតថ្លៃ ខណៈ សន្សំ កំពុងរីកចម្រើន។",
    answerEn: "No. Signing up is free, and every feature is free while Sansom grows.",
  },
];

export const FINAL_CTA = {
  title: "Start saving today",
  text: "Sign up in under a minute. Your first goal is one tap away.",
  button: "Create my free account",
} as const;
