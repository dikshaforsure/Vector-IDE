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
   | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay **test** keys |

   `REDIS_URL` is filled in automatically. `serviceAccountKey.json` is not needed.
4. In **Firebase → Authentication → Settings → Authorized domains**, add your `….onrender.com` domain. Google login fails without it.

Render redeploys whenever the connected branch changes.

## Limits of the free plan

- The app sleeps after 15 minutes without traffic. Waking it takes one to two minutes.
- The Redis store is not saved to disk, so a restart logs everyone out. Projects, files and credits are in MongoDB and are not affected.
- The terminal is not included. It gives shell access to its host, so it needs an isolated container per user before it can be public.

## Test the image locally

```sh
docker build --build-arg VITE_FIREBASE_API_KEY=your-key -t vector-ide .
docker run --rm -p 10000:10000 -e MONGODB_URI=... -e REDIS_URL=... -e OPENROUTER_API_KEY=... -e RAZORPAY_KEY_ID=... -e RAZORPAY_KEY_SECRET=... vector-ide
```

Login cookies need HTTPS. Browsers make an exception for `http://localhost`, though Safari may not.
