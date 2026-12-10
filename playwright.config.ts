import { defineConfig } from '@playwright/test';
import { loadEnvConfig } from '@next/env';

/**
 * Load .env.local into the TEST process, not just the server process.
 *
 * `next start` reads .env.local by itself, so the app was always configured —
 * but the specs read process.env directly to decide whether to skip, and
 * Playwright does not load env files. That is why the two DB-backed tests
 * skipped even with credentials on disk. Using Next's own loader keeps the
 * test process and the server process reading exactly the same values.
 */
loadEnvConfig(process.cwd());

export default defineConfig({
  testDir: './playwright',
  timeout: 30_000,
  retries: 1,
  reporter: [['line']],
  use: {
    baseURL: 'http://localhost:3941',
    /**
     * The cookie banner is a fixed bar at the bottom of every page for a first-time visitor and
     * would sit over the buttons these specs click. Every spec starts as a visitor who has
     * already answered it (Reject), which is also the state that keeps analytics off.
     * playwright/legal/consent.spec.ts overrides this to test the first-visit banner itself.
     */
    storageState: './playwright/support/consent-decided.json',
    /**
     * Keep a trace for anything that fails or flakes. A wizard spec that lands
     * on the wrong page fails as a locator timeout with no page snapshot, which
     * is a dead end at 3am — the trace has the URL, the DOM and the network.
     */
    trace: 'retain-on-failure',
  },
  /**
   * TWO servers, deliberately.
   *
   * 3941 runs the real configuration, including the real NTFY_TOPIC — the
   * PII spec asserts against messages actually published to that topic, so
   * redirecting the sink globally silently turns that test into one that
   * polls an empty topic and passes for the wrong reason. It nearly did.
   *
   * 3943 is the Stripe webhook's rig: a known signing secret and a push sink
   * on a loopback port the specs start, count and kill.
   */
  webServer: [
    {
      command: 'bunx next start -p 3941',
      port: 3941,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
      /**
       * The suite submits far more than a real visitor would, and every spec
       * hits the server from the same loopback address. At the production
       * limit of 5/hour the later submitting tests fail with 429 for a reason
       * that has nothing to do with what they assert - which is how the PII
       * test came back red the first time it was ever allowed to run.
       *
       * Caveat: `reuseExistingServer` means this does NOT apply to a server
       * you already had running. Restart it if a spec starts seeing 429.
       */
      TRIP_REQUEST_RATE_LIMIT: '1000',
      /**
       * A KNOWN staff-booking secret, so the Winnie specs can mint a staff
       * marker (playwright/support/staff-marker.ts) and reach the staff form
       * while the public sits on the join list. Deliberately not the real one.
       */
      STAFF_BOOKING_SECRET: 'pw-staff-secret',
      /**
       * Same reason, second route. /api/facility-signup allows 5 per IP per
       * hour; the facility spec posts nine times from one loopback address, so
       * the later tests 429 for a reason unrelated to what they assert. That is
       * how four of them came back red the first time they ran.
       */
      FACILITY_SIGNUP_RATE_LIMIT: '1000',
      /** Same reason, third route — the school specs post more than 5 times. */
      SCHOOL_BOOKING_RATE_LIMIT: '1000',
      /** Same reason, fourth route — the household specs post more than 5 times. */
      SCHOOL_HOUSEHOLD_RATE_LIMIT: '1000',
      /** Same reason, fifth route — the wheelchair waitlist specs post repeatedly. */
      WHEELCHAIR_WAITLIST_RATE_LIMIT: '1000',
      /**
       * NO REAL EMAIL FROM THE TEST SUITE.
       *
       * This file deliberately loads .env.local into the test process, and
       * `next start` reads it too. .env.local carries a REAL RESEND_API_KEY,
       * and lib/notifications.ts has no test guard — so every spec that
       * submits a booking sent real mail on the real account, and the operator
       * leg landed in Phil's actual inbox. That is how ~3,000 emails went out
       * against a business with no customers, until Resend answered
       * 429 monthly_quota_exceeded and production auto-replies went dark.
       *
       * Empty string, not a fake key: notifyOperatorEmail throws on a falsy
       * key BEFORE it builds a request, so this makes zero network calls.
       * A fake key would still reach api.resend.com and 401.
       *
       * The email legs then fail, are logged, and are swallowed — the
       * documented contract at the top of lib/notifications.ts. The row is
       * still written and every assertion in the suite still holds.
       *
       * @next/env does not overwrite a variable already present in the
       * environment, and '' is present. VERIFY after a full run: Resend's
       * dashboard must show zero sends for the window.
       */
      RESEND_API_KEY: '',
      /**
       * NO REAL STRIPE CUSTOMERS FROM THE TEST SUITE.
       *
       * A Full Year booking now creates a Stripe customer and a card page. .env.local can hold
       * a real key, so without this every school spec would write to the live account.
       * Empty means stripeConfigured() is false and the booking simply skips the card step.
       * The card specs use their own server (3945) pointed at a local fake.
       */
      STRIPE_SECRET_KEY: '',
      },
    },
    {
      command: 'bunx next start -p 3943',
      port: 3943,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        /**
         * A KNOWN signing secret. Deliberately not the real one: a test that
         * depends on a production secret being present on a laptop is a test
         * that skips, and a payment path is the last place to accept that.
         */
        STRIPE_WEBHOOK_SECRET: 'whsec_pw_test_secret',
        // The second Stripe endpoint: test-mode payments for test bookings (lib/stripe-mode.ts).
        STRIPE_TEST_WEBHOOK_SECRET: 'whsec_pw_testmode_secret',
        /**
         * The push sink, pointed at a loopback port the specs own. Capture
         * server up = "was the operator told?" is observable. Capture server
         * down = connection refused, which is the shape of ntfy being down and
         * is how the resilience test proves a dead sink cannot undo a payment.
         */
        NTFY_TOPIC: 'pw-test-topic',
        NTFY_BASE_URL: 'http://127.0.0.1:3942',
        /**
         * Same reason as the 3941 server, and not merely belt-and-braces: a
         * webServer `env` block is merged with process.env, and this config
         * loads .env.local into that — so WITHOUT this line the rig would still
         * hold the real key. Nothing here sends mail today, which is exactly
         * the state 3941 was in before a spec was added that did.
         */
        RESEND_API_KEY: '',
        /** Same reason as 3941: the webhook rig must never hold a real Stripe key. */
        STRIPE_SECRET_KEY: '',
      },
    },
    {
      /**
       * The card-on-file rig: a fake Stripe key and STRIPE_API_BASE pointing at
       * playwright/support/stub-stripe.mjs on 3944, which the card spec starts itself.
       * Nothing here can reach api.stripe.com.
       */
      command: 'bunx next start -p 3945',
      port: 3945,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        STRIPE_SECRET_KEY: 'sk_test_pw_stub_not_real',
        STRIPE_API_BASE: 'http://127.0.0.1:3944/v1',
        STRIPE_WEBHOOK_SECRET: 'whsec_pw_test_secret',
        /**
         * The test-mode pair (same fake values as the 3943 webhook rig). A Scholar TEST
         * booking — every parent address in the card spec is one — now runs its card step
         * in Stripe TEST mode, so this server needs a test key for the app to gate on and
         * a test webhook secret for the specs to sign test events with. Both point at the
         * same stub: the stub cannot tell keys apart, the app can, and that split is what
         * the test-mode specs assert. Without the key here, the return page reads a
         * cs_test_ session in test mode, finds no test key, and answers "finishing"
         * where the spec expects "saved".
         */
        STRIPE_TEST_SECRET_KEY: 'sk_test_pw_stub_testmode_not_real',
        STRIPE_TEST_WEBHOOK_SECRET: 'whsec_pw_testmode_secret',
        SCHOOL_BOOKING_RATE_LIMIT: '1000',
        SCHOOL_CARD_RATE_LIMIT: '1000',
        NTFY_TOPIC: 'pw-test-topic',
        NTFY_BASE_URL: 'http://127.0.0.1:3942',
        RESEND_API_KEY: '',
      },
    },
    {
      /**
       * The address-picker rig. Two servers, both owned by this config:
       *
       *   3946  playwright/support/stub-supabase.mjs - an in-memory PostgREST, so the
       *         trip-request route can INSERT and the spec can read the row back with
       *         no production credentials (the CI job has none).
       *   3947  the app, with a fake GOOGLE_MAPS_API_KEY so /request hands the form a
       *         key and the form tries to load Places. The specs answer that script
       *         request themselves (playwright/support/maps-stub.ts), so "the visitor
       *         picked a suggestion" is something a test can actually do.
       *
       * Nothing here reaches Google, Supabase, Resend or Stripe.
       */
      command: 'node playwright/support/stub-supabase.mjs 3946',
      port: 3946,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'bunx next start -p 3947',
      port: 3947,
      reuseExistingServer: true,
      timeout: 60_000,
      env: {
        GOOGLE_MAPS_API_KEY: 'pw-fake-maps-key',
        /** Same known staff-booking secret as the 3941 server: the address/price specs mint markers too. */
        STAFF_BOOKING_SECRET: 'pw-staff-secret',
        SUPABASE_URL: 'http://127.0.0.1:3946',
        SUPABASE_SERVICE_ROLE_KEY: 'stub',
        RESEND_API_KEY: '',
        STRIPE_SECRET_KEY: '',
        TRIP_REQUEST_RATE_LIMIT: '1000',
      },
    },
  ],
});
