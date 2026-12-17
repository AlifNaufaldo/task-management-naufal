import { Layers } from 'lucide-react';
import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = {
  title: 'Sign In | Task Management Platform',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reauth?: string }>;
}) {
  const params = await searchParams;
  const sessionExpired = params.reauth === '1';

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-dvh flex-col items-center justify-center px-4 py-10 pb-20 focus:outline-none sm:px-6"
    >
      <div className="mb-6 inline-flex items-center gap-2.5 text-center">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-2xs">
          <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="text-sm font-semibold tracking-tight text-slate-900">
          Task Management Platform
        </span>
      </div>
      <LoginForm sessionExpired={sessionExpired} />
    </main>
  );
}
