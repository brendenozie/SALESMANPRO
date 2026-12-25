import { notFound } from 'next/navigation';
import { 
  CalendarDaysIcon, 
  ClockIcon, 
  MapPinIcon, 
  UserIcon,
  ChevronLeftIcon
} from '@heroicons/react/24/outline';
import Link from 'next/link';

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

export default  function ScheduleClient({adminSlug, 
  studentName, enrolledClasses 
}: { 
  adminSlug: string;
  studentName: string; 
  enrolledClasses: any[]; 
}) {
  // const { adminSlug, studentId } = await params;
  // const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "";

  // const response = await fetch(`${baseUrl}/api/parent/student-classes?studentId=${studentId}`, {
  //   cache: 'no-store',
  // });

  // const result = await response.json();
  // if (!result.success) return notFound();

  // const { studentName, enrolledClasses } = result.data;

  // 1. Group schedules by Day of the Week
  const weeklyTimetable: Record<string, any[]> = {};
  DAYS.forEach(day => weeklyTimetable[day] = []);

  enrolledClasses.forEach((course: any) => {
    course.classSchedules?.forEach((slot: any) => {
      weeklyTimetable[slot.dayOfWeek.toUpperCase()]?.push({
        ...slot,
        courseName: course.name,
        room: course.room
      });
    });
  });

  // 2. Sort each day by Start Time
  DAYS.forEach(day => {
    weeklyTimetable[day].sort((a, b) => 
      String(a.startTime).localeCompare(String(b.startTime))
    );
  });

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-8 bg-[#fdfeff] dark:bg-slate-950 min-h-screen">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <Link 
          href={`/admin/${adminSlug}/parentchildren`}
          className="flex items-center text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition w-fit"
        >
          <ChevronLeftIcon className="h-4 w-4 mr-1" /> Back to Children
        </Link>
        
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Class Schedule: <span className="text-indigo-600 dark:text-indigo-400">{studentName}</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1">Weekly timetable and classroom locations.</p>
          </div>
          <div className="hidden md:flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2 rounded-2xl text-indigo-700 dark:text-indigo-300 text-sm font-semibold">
            <CalendarDaysIcon className="h-5 w-5" />
            Active Term
          </div>
        </div>
      </div>

      {/* Weekly Grid */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {DAYS.filter((day, i) => i < 5 || weeklyTimetable[day].length > 0).map((day) => (
          <div key={day} className="space-y-4">
            <div className="bg-slate-900 text-white p-3 rounded-2xl shadow-sm text-center">
              <h3 className="text-xs font-bold uppercase tracking-widest">{day.slice(0, 3)}</h3>
            </div>

            <div className="space-y-3">
              {weeklyTimetable[day].length > 0 ? (
                weeklyTimetable[day].map((session, idx) => {
                  const { startTime, endTime } = session;

                  return (
                    <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-sm hover:border-indigo-200 dark:hover:border-indigo-900 transition-all group">
                      <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md w-fit">
                          {startTime}
                        </span>
                        <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                          {session.courseName}
                        </h4>
                        
                        <div className="space-y-1">
                          <div className="flex items-center text-[11px] text-slate-500 dark:text-slate-400">
                            <MapPinIcon className="h-3 w-3 mr-1 text-slate-400" />
                            {session.room}
                          </div>
                          <div className="flex items-center text-[11px] text-slate-500 dark:text-slate-400">
                            <UserIcon className="h-3 w-3 mr-1 text-slate-400" />
                            {session.teacher}
                          </div>
                        </div>
                        <p className="text-[9px] text-slate-300 font-medium">Ends {endTime}</p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center bg-slate-50 dark:bg-slate-950 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">No Classes</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}