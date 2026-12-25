'use client';

import React, { useState, useEffect } from 'react';
import { 
  MagnifyingGlassIcon, 
  FunnelIcon, 
  ArrowUpTrayIcon,
  ChatBubbleLeftRightIcon,
  AcademicCapIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/24/solid';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';

export default function CourseEducatorDashboard({ context }: any) {
  const slug = String(useParams()?.slug || '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState('all'); // all, at-risk, top-performers

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await fetch(`/api/teacher/courses/${context.courseId}/reports?educatorId=${context.educatorId}${context.classroomId && context.classroomId !== 'General' ? `&classroomId=${context.classroomId}` : ''}`);
        const result = await res.json();
        if (result.success) setData(result.data);
      } catch (err) {
        toast.error("Failed to load academic data");
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [context.courseId]);

  const students = data?.studentReports || [];
  
  const filteredStudents = students.filter((s: any) => {
    const matchesSearch = s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.admissionNumber?.includes(searchTerm);
    if (filter === 'at-risk') return matchesSearch && s.average !== null && s.average < 50;
    if (filter === 'top') return matchesSearch && s.average !== null && s.average >= 80;
    return matchesSearch;
  });

  const exportCsv = () => {
    const cell = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Pupil', 'Admission number', 'Average %', 'Homework handed in', 'Homework set', 'Attendance %'], ...filteredStudents.map((s: any) => [s.name, s.admissionNumber, s.average, s.stats.assignments.completed, s.stats.assignments.total, s.stats.attendance.percentage])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    link.download = `${data?.courseTitle || 'subject'}-report.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const shown = (value: number | null | undefined) => (value === null || value === undefined ? '-' : `${value}%`);

  if (loading) return <div className="p-12 space-y-4">
    <div className="h-20 w-full bg-slate-100 dark:bg-slate-800 animate-pulse rounded-3xl" />
    <div className="grid grid-cols-3 gap-6">
        {[1,2,3].map(i => <div key={i} className="h-64 bg-slate-50 dark:bg-slate-950 animate-pulse rounded-[2.5rem]" />)}
    </div>
  </div>;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 p-4 lg:p-10 space-y-10">
      
      {/* HEADER SECTION */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-[0.2em]">
            <AcademicCapIcon className="h-4 w-4" />
            <span>Subject report</span>
          </div>
          <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {data?.courseTitle}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={exportCsv} aria-label="Export as CSV" className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-600 dark:text-slate-300 hover:shadow-md transition-all">
            <ArrowUpTrayIcon className="h-5 w-5" />
          </button>
          <Link href={`/admin/${slug}/teachersubjectlist/${context.courseId}/course-grades?classroomId=${context.classroomId}&scheduleId=${context.scheduleId}`} className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-4 rounded-2xl font-bold shadow-xl shadow-indigo-200 transition-all flex items-center gap-2">
            <ChartBarIcon className="h-5 w-5" />
            Open mark book
          </Link>
        </div>
      </header>

      {/* QUICK STATS BENTO */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Average mark', value: shown(data?.summary?.average), sub: 'All marks in this subject', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
          { label: 'Attendance', value: shown(data?.summary?.attendance), sub: 'Lessons marked', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
          { label: 'Need help', value: data?.summary?.needHelp ?? 0, sub: 'Average below 50%', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40' },
          { label: 'Homework handed in', value: shown(data?.summary?.handedIn), sub: 'Of all homework set', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40' },
        ].map((stat, i) => (
          <div key={i} className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm">
            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{stat.label}</p>
            <div className="flex items-end gap-2 mt-2">
              <span className={`text-3xl font-black ${stat.color}`}>{stat.value}</span>
              <span className="text-[10px] font-bold text-slate-400 mb-1">{stat.sub}</span>
            </div>
          </div>
        ))}
      </section>

      {/* TOOLBAR */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-grow">
          <MagnifyingGlassIcon className="absolute left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search students by name or ID..."
            className="w-full pl-16 pr-6 py-5 bg-white dark:bg-slate-900 border-none rounded-3xl shadow-sm focus:ring-4 focus:ring-indigo-500/10 transition-all font-medium text-slate-700 dark:text-slate-200"
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex bg-white dark:bg-slate-900 p-1.5 rounded-3xl shadow-sm">
          {['all', 'at-risk', 'top'].map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all ${filter === t ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
            >
              {t.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* ROSTER GRID */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {filteredStudents.map((student: any) => (
          <div key={student.studentId} className="group bg-white dark:bg-slate-900 rounded-[3rem] border border-slate-200/50 dark:border-slate-800 p-3 hover:shadow-2xl hover:shadow-indigo-200/40 hover:-translate-y-1 transition-all duration-500">
            <div className="p-6">
              <div className="flex justify-between items-start mb-6">
                <div className="relative">
                  <div className="h-20 w-20 rounded-[2rem] bg-indigo-50 dark:bg-indigo-950/40 border-4 border-white shadow-inner flex items-center justify-center overflow-hidden">
                    {student.image ? <img src={student.image} className="object-cover h-full w-full" /> : <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{student.name[0]}</span>}
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-white dark:bg-slate-900 p-1 rounded-full shadow-sm">
                    {(student.average ?? 0) >= 50 ? <CheckCircleIcon className="h-6 w-6 text-emerald-500" /> : <ExclamationCircleIcon className="h-6 w-6 text-amber-500" />}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Average</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white">{shown(student.average)}</p>
                </div>
              </div>

              <div className="space-y-1 mb-6">
                <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">{student.name}</h3>
                <p className="text-sm font-bold text-slate-400 uppercase tracking-tighter italic">{student.admissionNumber}</p>
              </div>

              {/* PROGRESS BARS */}
              <div className="space-y-4 mb-6">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase">
                    <span>Assignments</span>
                    <span>{student.stats.assignments.completed}/{student.stats.assignments.total}</span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-indigo-500 transition-all duration-1000" 
                      style={{ width: `${student.stats.assignments.total ? (student.stats.assignments.completed / student.stats.assignments.total) * 100 : 0}%` }} 
                    />
                  </div>
                </div>
                
                <div className="flex justify-between items-center py-3 px-4 bg-slate-50 dark:bg-slate-950 rounded-2xl">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Attendance</span>
                    <span className="text-sm font-black text-slate-700 dark:text-slate-200">{shown(student.stats.attendance.percentage)}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <Link href={`/admin/${slug}/report-card/${student.studentId}`} className="flex-1 py-4 bg-slate-900 text-white rounded-2xl font-bold text-xs hover:bg-indigo-600 transition-all shadow-lg shadow-slate-200 flex items-center justify-center gap-2">
                   Report card
                </Link>
                <Link href={`/admin/${slug}/teachersubjectlist/${context.courseId}/student-course-roster`} aria-label={`Message the parent of ${student.name}`} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-900 transition-all">
                  <ChatBubbleLeftRightIcon className="h-5 w-5" />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}