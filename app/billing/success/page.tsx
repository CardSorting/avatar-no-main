'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { auth } from '../../../src/infrastructure/firebase';

export default function BillingSuccessPage() {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      router.push('/dashboard/billing');
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    if (auth.currentUser) {
      window.dispatchEvent(new Event('focus'));
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="text-5xl">✅</div>
        <h1 className="text-2xl font-bold">Payment received</h1>
        <p className="text-slate-400 text-sm leading-relaxed">
          Stripe confirmed your checkout. Your Firestore subscription and credits will update
          momentarily through the secure backend webhook.
        </p>
        <Link
          href="/dashboard/billing"
          className="inline-flex items-center justify-center rounded-xl bg-[#00e59b] px-5 py-3 text-sm font-bold text-slate-950"
        >
          Return to billing
        </Link>
      </div>
    </div>
  );
}
