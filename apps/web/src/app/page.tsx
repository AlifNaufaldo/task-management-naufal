import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
        Task Management Platform
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Sign in to view your assigned work or manage team tasks.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Sign in
        </Link>
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Create account
        </Link>
      </div>
    </main>
  );
}
