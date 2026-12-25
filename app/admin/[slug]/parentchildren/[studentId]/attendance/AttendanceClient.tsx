import Link from "next/link";
import { CalendarDaysIcon, CheckCircleIcon, ChevronLeftIcon, ClockIcon, XCircleIcon } from "@heroicons/react/24/outline";

interface Register {
  total: number;
  present: number;
  absent: number;
  late: number;
  rate: number | null;
  recent: Array<{ id: string; date: string; status: string }>;
}

const LABELS: Record<string, { text: string; className: string }> = {
  PRESENT: { text: "Present", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  LATE: { text: "Late", className: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  ABSENT: { text: "Absent", className: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" },
  EXCUSED: { text: "Excused", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};

export default function AttendanceClient({ adminSlug, studentName, register }: { adminSlug: string; studentName: string; register: Register }) {
  const cards = [
    { label: "Attendance", value: register.rate === null ? "—" : `${register.rate}%`, icon: CalendarDaysIcon, tone: "text-indigo-600 dark:text-indigo-400" },
    { label: "Days present", value: register.present, icon: CheckCircleIcon, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Of them late", value: register.late, icon: ClockIcon, tone: "text-amber-600 dark:text-amber-400" },
    { label: "Days absent", value: register.absent, icon: XCircleIcon, tone: "text-rose-600 dark:text-rose-400" },
  ];
  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-8 min-h-screen">
      <div className="flex flex-col gap-4">
        <Link
          href={`/admin/${adminSlug}/parentchildren`}
          className="flex items-center text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition w-fit"
        >
          <ChevronLeftIcon className="h-4 w-4 mr-1" /> Back to Children
        </Link>
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Attendance: <span className="text-indigo-600 dark:text-indigo-400">{studentName}</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">From the school register, this term.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5">
            <Icon className={`h-6 w-6 ${tone}`} />
            <p className="mt-3 text-2xl font-black text-slate-900 dark:text-white">{value}</p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-6">
        <h2 className="font-bold text-slate-800 dark:text-slate-100 mb-4">Latest entries</h2>
        {register.recent.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">The school has not taken a register for {studentName} this term.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {register.recent.map((entry) => {
              const label = LABELS[entry.status] || LABELS.EXCUSED;
              return (
                <li key={entry.id} className="flex items-center justify-between py-3 text-sm">
                  <span className="text-slate-700 dark:text-slate-200">
                    {new Date(`${entry.date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${label.className}`}>{label.text}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
          Is an entry wrong?{" "}
          <Link href={`/admin/${adminSlug}/parentmessages`} className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Write to the teacher
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
