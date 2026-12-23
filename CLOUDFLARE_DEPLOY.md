# Cloudflare Preview Deployment

## One-time credentials

1. Create a scoped Cloudflare API token for the account that owns `retrorun`.
2. Grant only `Account > Workers Scripts > Edit` for that account.
3. Copy `.env.example` to `.env` and add the account ID and API token.
4. Never commit `.env` or paste the token into chat.

## Upload a preview

The Cloud Locker account backend is a private Worker service. Deploy it once
before uploading a site preview, and redeploy it whenever `worker.js` or
`wrangler.account.jsonc` changes:

```sh
pnpm run cloudflare:account:deploy
```

The service has no public `workers.dev` address. The main `retro-run` Worker
reaches it through the `ACCOUNT_API` service binding, and `/api/*` requests are
proxied by `site-worker.js`. Account passcodes are stored only as salted PBKDF2
hashes; `.env` remains local and must never be committed.

Locker Room player reports and game issue reports use restricted `send_email`
bindings. Before production deployment, onboard `retrorun.win` to Cloudflare
Email Service, verify `reports@retrorun.win` and `updates@retrorun.win` as
destinations, and allow `noreply@retrorun.win` as a sender. Player reports can
only go to `reports@retrorun.win`; game issue reports can only go to
`updates@retrorun.win`. Every report is stored in the account Durable Object
even if email delivery is temporarily unavailable.

Cloud Locker accounts use only a username and passcode. There is no email
address or confirmation step.

## Admin access

The `/admin` dashboard first sends an eight-digit code to `retrorun@schwartzdev.com`,
then requires the moderation password. The address must be a verified Cloudflare
email destination on the Workers Free plan. Failed attempts are rate-limited,
and admin sessions expire after 15 minutes.
The Accounts tab can permanently delete a player after the admin re-enters the
moderation password and the exact account tag. Deletion removes the player's
account, sign-ins, saves, scores, messages, and social links in one transaction.
Anonymized report records and a non-identifying admin action remain for safety
review. Test deletion with a disposable preview account before using it on a
real player; it cannot be undone from the dashboard.

The Compose tab sends public Locker Room posts or direct messages as the
reserved `Retro Run Admin (@admin)` system identity. It requires an active admin
session, applies chat length and rate limits, and records each send in Activity.
Players can reply to admin DMs in their existing friend-chat inbox.

Account changes should first use the isolated preview service so production
accounts are not modified during testing:

```sh
pnpm run cloudflare:account-preview:deploy
pnpm run cloudflare:preview:isolated
```

Preview versions uploaded with `wrangler.preview.jsonc` use a separate account
database. Do not promote one of those versions directly. For production,
deploy `wrangler.account.jsonc` after approval and upload a fresh website
version with the normal `wrangler.jsonc` binding.

Then upload the website preview:

Run:

```sh
pnpm run cloudflare:preview
```

This builds `dist/`, uploads a new immutable Worker version, and assigns the
`preview` alias. It does not change the active production deployment.

Record the version ID and preview URL printed by Wrangler.

## Promote an approved preview

Production promotions share the leaderboard's hourly release boundary. Prepare
and test the approved release before the next hour, then begin the production
backend and website deployment at the top of the hour. One-time GitHub Actions
workflows should start preparation about ten minutes early, wait until the exact
UTC hour, deploy the account backend first, and deploy the standard website
second. This keeps future promotions aligned with the hourly leaderboard update
instead of using a separate midnight release window.

In Cloudflare, open **Workers & Pages > retrorun > Deployments**, select the
approved version, choose **Promote deployment**, assign it 100% of traffic, and
confirm.

Or run:

```sh
pnpm run cloudflare:promote
```

Select the approved version ID, assign it 100% of traffic, and confirm the
deployment. Do not use `wrangler deploy`; that command uploads and immediately
deploys a new version without the preview approval step.

## Roll back

Open **Workers & Pages > retrorun > Deployments**, use the three-dot menu beside
the last known-good version, and choose **Rollback**.
