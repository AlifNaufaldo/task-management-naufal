'use client';

import {
  Activity,
  Layers,
  ListTodo,
  Loader2,
  LogOut,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getInitials } from '@/lib/task-helpers';
import { useCurrentUser } from '@/providers/auth-provider';

export function ProtectedHeader() {
  const { user, logout, isLoggingOut } = useCurrentUser();
  const pathname = usePathname();

  const isTasksActive = pathname === '/tasks' || pathname.startsWith('/tasks/');
  const isAdminActive = pathname.startsWith('/admin');
  const initials = getInitials(user.name);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-5">
          <Link
            href="/tasks"
            aria-label="Task Management home"
            className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-1.5 text-sm font-semibold tracking-tight text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-2xs">
              <Layers
                className="h-4 w-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
            <span className="hidden whitespace-nowrap md:inline">
              Task Management
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            <Link
              href="/tasks"
              aria-current={isTasksActive ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:px-3 sm:text-sm ${
                isTasksActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ListTodo
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Tasks</span>
            </Link>

            {user.role === 'ADMIN' ? (
              <Link
                href="/admin/events"
                aria-current={isAdminActive ? 'page' : undefined}
                aria-label="Event Analytics"
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:px-3 sm:text-sm ${
                  isAdminActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Activity
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="hidden min-[380px]:inline sm:hidden">
                  Analytics
                </span>
                <span className="hidden sm:inline">Event Analytics</span>
              </Link>
            ) : null}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 py-1 pr-2.5 pl-1">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-semibold text-white"
            >
              {initials}
            </span>
            <span className="hidden max-w-36 truncate text-xs font-medium text-slate-800 sm:inline md:max-w-44">
              {user.name}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${
                user.role === 'ADMIN'
                  ? 'border-slate-800 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? 'Signing out' : 'Sign out'}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:px-3"
          >
            {isLoggingOut ? (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <LogOut
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <span className="hidden sm:inline">
              {isLoggingOut ? 'Signing out...' : 'Sign out'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
