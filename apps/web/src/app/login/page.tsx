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
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="mb-6 text-center">
        <span className="text-sm font-semibold tracking-tight text-slate-900">
          Task Management Platform
        </span>
      </div>
      <LoginForm sessionExpired={sessionExpired} />
    </main>
  );
}
