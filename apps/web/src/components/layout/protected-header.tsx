'use client';

import {
  Activity,
  ChevronDown,
  Layers,
  ListTodo,
  Loader2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { getInitials } from '@/lib/task-helpers';
import { useCurrentUser } from '@/providers/auth-provider';

export function ProtectedHeader() {
  const { user, logout, isLoggingOut } = useCurrentUser();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const isTasksActive = pathname === '/tasks' || pathname.startsWith('/tasks/');
  const isAdminActive = pathname.startsWith('/admin');
  const initials = getInitials(user.name);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Link
            href="/tasks"
            aria-label="Task Management home"
            className="group inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-1 text-sm font-semibold tracking-tight text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white shadow-2xs transition-transform duration-150 group-hover:scale-105">
              <Layers
                className="h-4 w-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
            <span className="hidden whitespace-nowrap md:inline">
              Task Management
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100/80 p-1 shadow-2xs"
          >
            <Link
              href="/tasks"
              aria-current={isTasksActive ? 'page' : undefined}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:text-sm ${
                isTasksActive
                  ? 'bg-white text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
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
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:text-sm ${
                  isAdminActive
                    ? 'bg-white text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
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

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={`Account menu for ${user.name}`}
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border py-1 pr-2.5 pl-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              menuOpen
                ? 'border-slate-900 bg-slate-50'
                : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-semibold text-white"
            >
              {initials}
            </span>
            <span className="hidden max-w-36 truncate text-xs font-medium text-slate-800 sm:inline md:max-w-44">
              {user.name}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                menuOpen ? 'rotate-180 text-slate-900' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {menuOpen ? (
            <div
              id={menuId}
              role="menu"
              aria-label="Account options"
              className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-lg"
            >
              <div className="border-b border-slate-100 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-950">
                    {user.name}
                  </p>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${
                      user.role === 'ADMIN'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {user.role === 'ADMIN' ? (
                      <ShieldCheck
                        className="h-3 w-3 shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    ) : null}
                    {user.role}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  {user.email}
                </p>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                  disabled={isLoggingOut}
                  className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-700 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-slate-900 disabled:text-slate-400"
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
                  <span>{isLoggingOut ? 'Signing out...' : 'Sign out'}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
