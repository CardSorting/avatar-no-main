import Link from "@/components/Link";

/**
 * Billing cancel landing. Stripe redirects here (STRIPE_CHECKOUT_CANCEL_URL)
 * when the user abandons checkout. No credits are charged.
 */
export const dynamic = "force-static";

export default function BillingCancelPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold text-white">Checkout cancelled</h1>
      <p className="mt-3 text-sm text-gray-400">No charge was made. You can try again anytime.</p>
      <div className="mt-8 flex justify-center">
        <Link href="/forge/credits" className="rounded-lg bg-neon px-5 py-2.5 font-medium text-white shadow-glow">
          Back to Credits
        </Link>
      </div>
    </div>
  );
}
