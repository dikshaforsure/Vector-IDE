import Stripe from "stripe"

const key=process.env.STRIPE_SECRET_KEY || ""

// null until a real key is set, so the rest of the app works without payments.
const stripe=/^(sk|rk)_/.test(key)?new Stripe(key):null

export default stripe
