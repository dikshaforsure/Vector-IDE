# Deploy to Render (free)

`render.yaml` creates one free web service (frontend, gateway and services in one container) and one free Redis-compatible store. MongoDB stays on Atlas.

## Steps

1. Push this code to GitHub.
2. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0`. Render's free plan has no fixed address of its own, so use a strong database password.
3. In **Render → New → Blueprint**, pick this repository and enter:

   | Variable | Value |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | From `frontend/.env` |
   | `MONGODB_URI` | From any `backend/services/*/.env`. The database name at the end is replaced for each service. |
   | `OPENROUTER_API_KEY` | From `backend/services/ai/.env` |
   | `STRIPE_SECRET_KEY` | Stripe **test** secret key (`sk_test_…`). Enter `none` to run without payments. |
   | `STRIPE_WEBHOOK_SECRET` | Enter `none` for now, see [Payments](#payments) |

   `REDIS_URL` is filled in automatically. `serviceAccountKey.json` is not needed.
4. In **Firebase → Authentication → Settings → Authorized domains**, add your `….onrender.com` domain. Google login fails without it.

Render redeploys whenever the connected branch changes.

## Payments

Stripe does not offer open sign-up in India: [new accounts there are invite-only](https://support.stripe.com/questions/stripe-accounts-are-invite-only-in-india). Without a key the app works, but upgrading shows "Payments aren't available yet."

1. In Stripe, copy the test secret key into `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint for `https://your-app.onrender.com/api/payment/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
3. Copy its signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`. Without it, customers who close the tab before returning to the app don't get their credits.
4. Test with card `4242 4242 4242 4242`, any future date and any CVC.

To test locally, put both variables in `backend/services/payment/.env`.

## Limits of the free plan

- The app sleeps after 15 minutes without traffic. Waking it takes one to two minutes.
- The Redis store is not saved to disk, so a restart logs everyone out. Projects, files and credits are in MongoDB and are not affected.
- The terminal is not included. It gives shell access to its host, so it needs an isolated container per user before it can be public.

## Test the image locally

```sh
docker build --build-arg VITE_FIREBASE_API_KEY=your-key -t vector-ide .
docker run --rm -p 10000:10000 -e MONGODB_URI=... -e REDIS_URL=... -e OPENROUTER_API_KEY=... vector-ide
```

Login cookies need HTTPS. Browsers make an exception for `http://localhost`, though Safari may not.
