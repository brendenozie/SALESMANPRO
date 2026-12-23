import Link from "next/link";

const TOPICS = [
  ["profile", "My tickets", "Open your QR codes, check a payment or ask for a refund."],
  ["returns", "Refunds and cancellation", "What happens when you or the organiser cancel."],
  ["products", "Find an event", "See what is coming up and get tickets."],
  ["contact", "Contact us", "Ask us anything that is not answered here."],
];

export default async function HelpCenterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <main className="min-h-[70vh] bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pt-28 pb-16 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Help</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {TOPICS.map(([path, title, text]) => (
            <Link key={path} href={`/site/${slug}/events/${path}`} className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl hover:border-zinc-400">
              <h2 className="font-bold">{title}</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{text}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
