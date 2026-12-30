# DEat website

One Next.js app (JSX + Tailwind CSS) with four parts and its own API. It uses the same Supabase database
and ImageKit account as the DEat phone apps.

| Address | Who it is for | Code |
| --- | --- | --- |
| `/` | customers | `src/customer`, `src/app/(site)` |
| `/vendor` | restaurants | `src/vendor`, `src/app/vendor` |
| `/driver` | delivery partners | `src/driver`, `src/app/driver` |
| `/admin` | the DEat team, restaurant owners and managers | `src/admin`, `src/app/admin` |
| `/api/v1/*` | the API behind all of them ([routes](docs/API_ROUTES.md)) | `src/server`, `src/pages/api` |

## Run it

```
npm install
cp .env.example .env     # then fill it in
npm run dev              # http://localhost:3000
```

`npm test` runs the tests, `npm run build` then `npm start` runs the site as in production.
Used a new icon name? `npm run icons` rebuilds `public/icons.svg` (dev and build do it by themselves).

## Going live

1. Use a host that keeps one Node.js process running all the time (a VPS, Render, Railway...). The API keeps
   its rate limits and background jobs in memory, so run **one** instance. On serverless hosting, set
   `BACKGROUND_JOBS=off` and `CRON_SECRET`, and call `/api/cron/tick` every minute; rate limits are weaker there.
2. Set `SITE_URL` to the https address and `TRUST_PROXY=1` when there is a proxy or load balancer in front.
3. Online payments: set the three `RAZORPAY_*` values and add a webhook in Razorpay for
   `https://<your-domain>/api/v1/webhooks/razorpay` (events `payment_link.paid`, `payment_link.expired`,
   `payment_link.cancelled`). If one is missing or wrong, online payment stays off, the log says why, and customers
   can use cash and the wallet. An order becomes paid only after the server has asked Razorpay itself: when the webhook
   comes, when the customer returns to the order, and once a minute for payments still open. So it also works on
   localhost, where webhooks cannot arrive. Test keys are ignored in production unless `RAZORPAY_TEST_MODE=on`.
4. Mail: set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` (verified in Brevo), then try it with
   `node --env-file=.env scripts/test-mail.mjs you@example.com`. The website then mails sign-in codes, and news about
   orders (new and cancelled to the restaurant; accepted, declined and cancelled to the customer). The last 60 mails of a
   day are kept for sign-in codes. Supabase never sends a mail itself: if Brevo fails, the person is told
   to try again later and the log says why. `account_not_activated`: ask contact@brevo.com to activate the account.
   `ip_not_authorised`: switch Brevo's "Authorised IPs" setting off on a host such as Vercel, whose address changes.
   In Supabase, Authentication, "Email OTP length" must be 6, like the boxes on the page.
   Sign-in by mobile number (optional): switch on Authentication, Providers, Phone in Supabase and enter an SMS
   provider there. The website asks Supabase and offers it to customers within five minutes; no setting here.
   Every SMS costs money: keep Supabase's own SMS limit low. A number and an email are two separate accounts.
5. Google sign-in (optional): make a "Web application" OAuth client in Google Cloud and allow the website's
   address as a JavaScript origin. Put its client ID in `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. The server checks Google's
   answer itself: nothing to set in Supabase, and no client secret.
6. Fill in `COMPANY` in `src/customer/legal.jsx`, and have a lawyer read `/privacy` and `/terms`.
7. Set `NEXT_PUBLIC_MAP_TILE_URL` to a map provider you have a plan with. `NEXT_PUBLIC_*` values are built in:
   run `npm run build` again after changing one.

## Database changes

`supabase/migrations` holds the changes made for the website (nutrition of dishes, freeing the mobile number of a
deleted account). They go on top of the migrations of the phone-app project, which uses the same database. Until
the nutrition one has run, the website simply hides everything about nutrition.

## Commission

DEat keeps a share of the food sales of every delivered order (15% unless changed), never of the tax or the
delivery fee; in-store sales have none. Admin, Payouts: "Commission for all" changes the general rate, and a
restaurant can get a rate of its own. An order keeps the rate it was delivered with. The owner sees it on every
order and under Earnings; managers do not.

## How sign-in works

The access token stays in the page's memory. The refresh token is an httpOnly, SameSite=Strict cookie, one per
part of the site, so scripts can never read it. The server checks the role on every call; what a page hides is
only for convenience.

While `SIGN_IN_WITH` is `password` (the default) nobody needs a mail to sign in. Customers, and people who want
to apply with a restaurant, create an account themselves. The super admin makes the passwords of riders (Riders,
Password) and of owners and managers (Restaurants, Staff, Password); each is shown once.

Nobody checks that an address belongs to the person who signs up, so the account is marked `email_unproven`: it
gets no order mails, and its password and sessions end as soon as the owner of the address signs in with a code,
or an admin gives that address a role. An applicant whose restaurant is approved keeps the password.

Set `SIGN_IN_WITH=code` and redeploy when Brevo sends mail: everybody then signs in with a code again, with the
same accounts and orders. The admin website takes both.
