import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ProtectedHeader } from '@/components/layout/protected-header';
import type { AuthUser } from '@/lib/types';
import { AuthProvider } from '@/providers/auth-provider';

function getApiInternalUrl(): string {
  return process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
}

async function fetchCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((item) => `${item.name}=${item.value}`)
    .join('; ');

  if (!cookieHeader) {
    return null;
  }

  try {
    const res = await fetch(`${getApiInternalUrl()}/api/v1/auth/me`, {
      method: 'GET',
      headers: {
        cookie: cookieHeader,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return null;
    }

    const user = (await res.json()) as AuthUser;
    return user;
  } catch {
    return null;
  }
}

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await fetchCurrentUser();

  if (!user) {
    redirect('/login?reauth=1');
  }

  return (
    <AuthProvider initialUser={user}>
      <div className="flex min-h-screen flex-col bg-slate-50">
        <ProtectedHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 text-xs text-slate-600 sm:px-6">
            <span>Task Management Platform</span>
            <span>Signed in as {user.email}</span>
          </div>
        </footer>
      </div>
    </AuthProvider>
  );
}
