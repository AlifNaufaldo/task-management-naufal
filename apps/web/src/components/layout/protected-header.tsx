'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCurrentUser } from '@/providers/auth-provider';

export function ProtectedHeader() {
  const { user, logout, isLoggingOut } = useCurrentUser();
  const pathname = usePathname();

  const isTasksActive = pathname === '/tasks' || pathname.startsWith('/tasks/');
  const isAdminActive = pathname.startsWith('/admin');

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/tasks"
            className="text-sm font-semibold tracking-tight text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Task Management
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            <Link
              href="/tasks"
              aria-current={isTasksActive ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                isTasksActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Tasks
            </Link>

            {user.role === 'ADMIN' ? (
              <Link
                href="/admin/events"
                aria-current={isAdminActive ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  isAdminActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                Event Analytics
              </Link>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-right">
            <span className="max-w-36 truncate text-sm font-medium text-slate-800 sm:max-w-52">
              {user.name}
            </span>
            <span
              className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${
                user.role === 'ADMIN'
                  ? 'border-slate-800 bg-slate-900 text-white'
                  : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            disabled={isLoggingOut}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
          >
            {isLoggingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </div>
    </header>
  );
}
