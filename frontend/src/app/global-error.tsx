'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 p-6 font-sans text-slate-900">
        <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-rose-900">Application Error</h2>
          <p className="mt-1.5 text-xs text-slate-600">
            {error.message || 'A critical error occurred. Please reload the page.'}
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
