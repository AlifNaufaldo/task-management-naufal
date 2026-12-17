'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, apiFetch } from '@/lib/api-client';
import { track } from '@/lib/tracker';
import type { AuthUser } from '@/lib/types';

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Enter a valid email address')
    .max(255, 'Email must be at most 255 characters'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password must be at most 128 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS: Array<{
  label: string;
  role: string;
  email: string;
  password: string;
}> = [
  {
    label: 'Admin',
    role: 'ADMIN',
    email: 'admin@example.com',
    password: 'Admin123!',
  },
  {
    label: 'Alice',
    role: 'USER',
    email: 'alice@example.com',
    password: 'User123!',
  },
  {
    label: 'Bob',
    role: 'USER',
    email: 'bob@example.com',
    password: 'User123!',
  },
];

export function LoginForm({ sessionExpired }: { sessionExpired: boolean }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const result = await apiFetch<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: {
          email: values.email.trim().toLowerCase(),
          password: values.password,
        },
        skipAuthRefresh: true,
      });
      track('login', { role: result.user.role }, { immediate: true });
      router.replace('/tasks');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    }
  };

  const applyDemoAccount = (email: string, password: string) => {
    setServerError(null);
    setValue('email', email, { shouldValidate: true, shouldDirty: true });
    setValue('password', password, { shouldValidate: true, shouldDirty: true });
  };

  return (
    <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Sign in to workspace
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Enter your credentials or select a seeded demo account below.
        </p>
      </div>

      {sessionExpired && !serverError ? (
        <div
          role="status"
          className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
        >
          Your session ended or is no longer valid. Please sign in again.
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="mt-4 rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}

      <div className="mt-5">
        <p className="text-xs font-medium text-slate-700">
          Quick-fill demo account
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {DEMO_ACCOUNTS.map((demo) => (
            <button
              key={demo.email}
              type="button"
              onClick={() => applyDemoAccount(demo.email, demo.password)}
              className="flex min-h-11 flex-col items-start justify-center rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-left transition hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-200"
            >
              <span className="text-xs font-semibold text-slate-900">
                {demo.label}
              </span>
              <span className="text-[11px] font-medium text-slate-600">
                {demo.role}
              </span>
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="mt-6 space-y-4"
      >
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            {...register('email')}
            className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
          {errors.email ? (
            <p id="login-email-error" className="mt-1.5 text-xs text-red-700">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? 'login-password-error' : undefined
            }
            {...register('password')}
            className="mt-1.5 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
          {errors.password ? (
            <p
              id="login-password-error"
              className="mt-1.5 text-xs text-red-700"
            >
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:bg-slate-950 disabled:bg-slate-400"
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600">
        Need an account?{' '}
        <Link
          href="/register"
          className="font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Create a standard account
        </Link>
      </p>
    </div>
  );
}
