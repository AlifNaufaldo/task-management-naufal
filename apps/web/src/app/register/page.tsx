import type { Metadata } from 'next';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata: Metadata = {
  title: 'Create Account | Task Management Platform',
};

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="mb-6 text-center">
        <span className="text-sm font-semibold tracking-tight text-slate-900">
          Task Management Platform
        </span>
      </div>
      <RegisterForm />
    </main>
  );
}
