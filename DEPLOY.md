# Deploy to AWS Amplify (free)

One Amplify app runs everything: the frontend, gateway and services (without the terminal), as one Node server. MongoDB stays on Atlas. `amplify.jsonc` and `amplify.sh` describe the build.

## Steps

1. Install the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and run `aws login`.
2. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0`. Amplify has no fixed address of its own, so use a strong database password.
3. Set the variables. They apply to the `preview` environment; add `--env production` for the public site.

   | Variable | Value |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | From `frontend/.env`. Public, not a secret. |
   | `MONGODB_URI` | **Secret.** From any `backend/services/*/.env`. The database name at the end is replaced for each service. |
   | `OPENROUTER_API_KEY` | **Secret.** From `backend/services/ai/.env` |
   | `TRUST_PROXY_HOPS` | `4`. Amplify's proxies, so that login limits count real visitors. |
   | `APP_URL` | The site's address, for returning from Stripe |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | **Secret, optional.** See [Payments](#payments) |

   ```sh
   aws amplifygen3 var set TRUST_PROXY_HOPS 4
   aws amplifygen3 var set MONGODB_URI --secret   # asks for the value
   ```
4. Run `aws amplifygen3 deploy` for a preview, or add `--env production` for the public site. Changed variables need a new deploy.
5. In **Firebase → Authentication → Settings → Authorized domains**, add the Amplify domain. Google login fails without it.

## Custom domain

```sh
aws amplifygen3 domain add www.example.com --env production
```

Add the DNS records it prints at your domain provider. Amplify creates and renews the HTTPS certificate. Then add the domain in Firebase and set `APP_URL` to it.

## Payments

Stripe does not offer open sign-up in India: [new accounts there are invite-only](https://support.stripe.com/questions/stripe-accounts-are-invite-only-in-india). Without a key the app works, but upgrading shows "Payments aren't available yet."

1. In Stripe, copy the test secret key into `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint for `https://your-site/api/payment/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
3. Copy its signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`. Without it, customers who close the tab before returning to the app don't get their credits.
4. Test with card `4242 4242 4242 4242`, any future date and any CVC.

To test locally, put both variables in `backend/services/payment/.env`.

## Limits

- Amplify ends every request after 60 seconds. The AI pauses a longer task after 50 seconds and the app continues it. A single AI reply that needs longer than that fails.
- The free Basic plan has monthly limits on compute, requests and traffic. The site pauses at a limit instead of costing money.
- Rate limits are counted per server instance, so they are looser when Amplify runs several.
- The terminal is not included. It gives shell access to its host, so it needs an isolated container per user before it can be public. Amplify also doesn't support WebSockets.

## Run the same server elsewhere

The `Dockerfile` builds the same app for any host that runs containers:

```sh
docker build --build-arg VITE_FIREBASE_API_KEY=your-key -t vector-ide .
docker run --rm -p 10000:10000 -e MONGODB_URI=... -e OPENROUTER_API_KEY=... vector-ide
```

Login cookies need HTTPS. Browsers make an exception for `http://localhost`, though Safari may not.
