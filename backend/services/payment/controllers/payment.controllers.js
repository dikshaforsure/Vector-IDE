import stripe from "../config/stripe.js"
import Payment from "../models/payment.model.js"
import { addCredits } from "../utils/updateCredits.js"

const Plans = {
    pro: {
        name: "Pro",
        amount: 29900,
        credits: 3000,
    },

    team: {
        name: "Team",
        amount: 79900,
        credits: 9000,
    },
}

const appUrl = (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, "")

// Adds the credits for a paid Checkout session exactly once. Both the return page and the
// webhook call this, often at the same moment.
const fulfil = async (session) => {
    if (session.payment_status !== "paid") return "pending"

    const claimed = await Payment.findOneAndUpdate(
        { stripeSessionId: session.id, status: { $ne: "paid" } },
        { status: "paid", stripePaymentIntentId: session.payment_intent }
    )
    if (!claimed) return "paid"

    const added = await addCredits({ userId: String(claimed.userId), credits: claimed.credits })
    if (!added) {
        // Release the claim so the webhook or the customer can retry.
        await Payment.updateOne({ _id: claimed._id }, { status: "created" })
        throw new Error("credits could not be added")
    }
    return "paid"
}

export const createCheckout = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(400).json({ message: "userid is not found" })
        }
        if (!stripe) {
            return res.status(503).json({ message: "Payments aren't available yet." })
        }
        const { plan } = req.body
        const selectedPlan = Object.hasOwn(Plans, plan) && Plans[plan]
        if (!selectedPlan) {
            return res.status(400).json({ message: "plan is not found" })
        }

        const session = await stripe.checkout.sessions.create({
            mode: "payment",
            line_items: [{
                quantity: 1,
                price_data: {
                    currency: "inr",
                    unit_amount: selectedPlan.amount,
                    product_data: { name: `Vector-IDE ${selectedPlan.name}`, description: `${selectedPlan.credits} AI credits` }
                }
            }],
            client_reference_id: userId,
            metadata: { userId, plan },
            success_url: `${appUrl}/plan?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${appUrl}/plan?cancelled=1`
        })

        await Payment.create({
            userId,
            plan,
            credits: selectedPlan.credits,
            amount: selectedPlan.amount,
            stripeSessionId: session.id,
            currency: "INR",
            status: "created"
        })

        return res.status(201).json({ url: session.url })
    } catch (error) {
        console.log("create checkout error", error.message)
        return res.status(500).json({ message: "Couldn't start the payment. Try again." })
    }
}

export const verify = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]
        const sessionId = req.body?.sessionId
        if (!userId || typeof sessionId !== "string" || !sessionId) {
            return res.status(400).json({ message: "sessionId is required" })
        }

        const payment = await Payment.findOne({ stripeSessionId: sessionId, userId })
        if (!payment) {
            return res.status(404).json({ message: "payment is not found" })
        }
        // The webhook usually gets here first.
        if (payment.status === "paid") {
            return res.status(200).json({ status: "paid" })
        }
        if (!stripe) {
            return res.status(503).json({ message: "Payments aren't available yet." })
        }

        const session = await stripe.checkout.sessions.retrieve(sessionId)
        return res.status(200).json({ status: await fulfil(session) })
    } catch (error) {
        console.log("verify payment error", error.message)
        return res.status(502).json({ message: "Couldn't confirm the payment yet. Refresh this page to try again." })
    }
}

// Called by Stripe, not by a logged-in user, so the signature is what proves the request is real.
export const webhook = async (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET || ""
    // Never accept a placeholder: anyone could guess it and forge a payment.
    if (!stripe || !secret.startsWith("whsec_")) {
        return res.status(503).json({ message: "webhook is not configured" })
    }

    let event
    try {
        event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret)
    } catch (error) {
        return res.status(400).json({ message: "invalid signature" })
    }

    try {
        if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
            await fulfil(event.data.object)
        }
        return res.status(200).json({ received: true })
    } catch (error) {
        console.log("webhook error", error.message)
        // Stripe retries on an error status.
        return res.status(500).json({ message: "could not process the event" })
    }
}
