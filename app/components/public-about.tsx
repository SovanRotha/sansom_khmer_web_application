/**
 * More about Sansom below the sign-in card, in Khmer and English at once. People search in both,
 * and the server renders the page before the browser picks a language, so both stay in the HTML.
 */

const steps = [
  {
    km: "កត់ត្រា",
    en: "Record",
    textKm: "វាយ “កាហ្វេ 2.5” ក្នុងកម្មវិធី ឬផ្ញើទៅ bot Telegram។ ប្រាក់រៀល ឬដុល្លារ ក៏បាន។",
    textEn: "Type “coffee 2.5” in the app or send it to the Telegram bot, in riel or dollars.",
  },
  {
    km: "មើល",
    en: "See",
    textKm: "ឃើញលុយទៅណាខ្លះ តាមប្រភេទ តាមថ្ងៃ និងតាមគណនីនីមួយៗ។",
    textEn: "See where your money goes, by category, by day and by account.",
  },
  {
    km: "សន្សំ",
    en: "Save",
    textKm: "ដាក់គោលដៅ ដូចជាទូរស័ព្ទថ្មី ឬដើរលេង ហើយ សន្សំ ប្រាប់ថាត្រូវសន្សំប៉ុន្មាន ក្នុងមួយថ្ងៃ មួយសប្ដាហ៍ ឬមួយខែ។",
    textEn: "Set a goal, like a new phone or a trip, and Sansom tells you how much to put aside each day, week or month.",
  },
];

const questions = [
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
    answerKm: "ទេ។ ការចុះឈ្មោះ គឺឥតគិតថ្លៃ។",
    answerEn: "No. Signing up is free.",
  },
];

export function PublicAbout() {
  return (
    <div className="relative mx-auto mt-16 w-full max-w-6xl space-y-12 sm:mt-20">
      <section aria-labelledby="about-how">
        <h2 id="about-how" className="text-2xl font-semibold tracking-tight text-slate-950">
          <span lang="km">សន្សំ ដំណើរការយ៉ាងដូចម្ដេច</span>
          <span className="mt-1 block text-base font-medium text-slate-500">How Sansom works</span>
        </h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.en} className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm shadow-slate-200/40">
              <span className="flex size-9 items-center justify-center rounded-full bg-orange-50 font-semibold text-orange-600 ring-1 ring-inset ring-orange-100">
                {index + 1}
              </span>
              <h3 className="mt-3 font-semibold text-slate-900">
                <span lang="km">{step.km}</span> · {step.en}
              </h3>
              <p lang="km" className="mt-1 text-sm text-slate-700">{step.textKm}</p>
              <p className="mt-1 text-sm text-slate-500">{step.textEn}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="about-questions">
        <h2 id="about-questions" className="text-2xl font-semibold tracking-tight text-slate-950">
          <span lang="km">សំណួរដែលគេសួរញឹកញាប់</span>
          <span className="mt-1 block text-base font-medium text-slate-500">Questions people ask</span>
        </h2>
        <dl className="mt-5 grid gap-3 md:grid-cols-2">
          {questions.map((question) => (
            <div key={question.en} className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm shadow-slate-200/40">
              <dt className="font-semibold text-slate-900">
                <span lang="km" className="block">{question.km}</span>
                <span className="block text-sm font-medium text-slate-500">{question.en}</span>
              </dt>
              <dd className="mt-2 text-sm">
                <p lang="km" className="text-slate-700">{question.answerKm}</p>
                <p className="mt-1 text-slate-500">{question.answerEn}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
