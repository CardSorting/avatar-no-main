'use client';

import Link from 'next/link';

export default function BillingCancelPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="text-5xl">↩️</div>
        <h1 className="text-2xl font-bold">Checkout canceled</h1>
        <p className="text-slate-400 text-sm leading-relaxed">
          No charges were made. You can restart checkout from the billing dashboard whenever you
          are ready.
        </p>
        <Link
          href="/dashboard/billing"
          className="inline-flex items-center justify-center rounded-xl border border-slate-700 px-5 py-3 text-sm font-bold text-slate-100"
        >
          Back to billing
        </Link>
      </div>
    </div>
  );
}
