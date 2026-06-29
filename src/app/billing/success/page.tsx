import Link from "@/components/Link";

/**
 * Billing success landing. Stripe redirects here (STRIPE_CHECKOUT_SUCCESS_URL)
 * after a completed Checkout. Credits are granted by the webhook, so this page
 * just confirms and links back to the forge.
 */
export const dynamic = "force-static";

export default function BillingSuccessPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold text-white">Payment complete</h1>
      <p className="mt-3 text-sm text-gray-400">
        Your credits will appear in your balance momentarily once the payment is confirmed.
      </p>
      <div className="mt-8 flex justify-center gap-4 text-sm">
        <Link href="/forge/credits" className="rounded-lg bg-neon px-5 py-2.5 font-medium text-white shadow-glow">
          Back to Credits
        </Link>
        <Link href="/forge" className="rounded-lg border border-edge px-5 py-2.5 text-gray-200">
          Open the Forge
        </Link>
      </div>
    </div>
  );
}
