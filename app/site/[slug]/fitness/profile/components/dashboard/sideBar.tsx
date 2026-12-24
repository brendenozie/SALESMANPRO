'use client';

import { signOut } from 'next-auth/react';
import { Squares2X2Icon, BoltIcon, BookOpenIcon, ChatBubbleLeftIcon, Cog6ToothIcon, BanknotesIcon, ArrowRightOnRectangleIcon } from '@heroicons/react/24/solid';

export type View = 'dashboard' | 'payments' | 'workouts' | 'programs' | 'messages' | 'settings';
const ITEMS: Array<{ id: View; label: string; icon: any }> = [
  { id: 'dashboard', label: 'Membership', icon: Squares2X2Icon },
  { id: 'payments', label: 'Payments', icon: BanknotesIcon },
  { id: 'workouts', label: 'Training', icon: BoltIcon },
  { id: 'programs', label: 'Programmes', icon: BookOpenIcon },
  { id: 'messages', label: 'Messages', icon: ChatBubbleLeftIcon },
  { id: 'settings', label: 'My details', icon: Cog6ToothIcon },
];

/** A row that scrolls sideways on a phone, a column on a computer. */
export default function Sidebar({ activeView, setActiveView, home }: { activeView: View; setActiveView: (view: View) => void; home: string }) {
  return (
    <nav aria-label="My account" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {ITEMS.map((item) => (
        <button key={item.id} type="button" onClick={() => setActiveView(item.id)} aria-current={activeView === item.id ? 'page' : undefined}
          className={`flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 font-bold ${activeView === item.id ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800'}`}>
          <item.icon className="h-5 w-5" />{item.label}
        </button>
      ))}
      <button type="button" onClick={() => signOut({ redirect: true, callbackUrl: home })} className="flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 font-bold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"><ArrowRightOnRectangleIcon className="h-5 w-5" />Sign out</button>
    </nav>
  );
}
