import axios from "axios"

// 1,000 credits are worth about 1 US dollar.
const PER_THOUSAND_READ = 1
const PER_THOUSAND_WRITTEN = 5
const CREDITS_PER_DOLLAR = 1000
// If a more expensive model is chosen, credits still cover at least twice what it costs.
const MIN_MARKUP = 2

// One task never uses more than this, so nobody loses all their credits to a single request.
export const MAX_TASK = 600
// Enough for a short answer.
export const MIN_TASK = 10
const ESTIMATES = { small: { from: 50, to: 150 }, medium: { from: 120, to: 300 }, large: { from: 250, to: MAX_TASK } }
export const estimateFor = (size) => ESTIMATES[size] || ESTIMATES.medium

// What one reply of the model is worth. The same work costs the same with every provider.
export const priceOf = (reply) => {
    const { input_tokens: read = 0, output_tokens: written = 0 } = reply.usage_metadata || {}
    const cost = Number(reply.response_metadata?.usage?.cost) || 0
    return Math.max((read * PER_THOUSAND_READ + written * PER_THOUSAND_WRITTEN) / 1000, cost * CREDITS_PER_DOLLAR * MIN_MARKUP)
}

const auth = async (path, data) => (await axios.post(`${process.env.AUTH_SERVICE}/user/${path}`, data)).data

export const getCredits = async (userId) => (await auth("credits", { userId })).credits
// Takes what is left if the user has less, and returns how much was taken.
export const chargeCredits = async (userId, amount) => (await auth("charge-credits", { userId, amount })).charged

export const refundCredits = async (userId, amount) => {
    try {
        await auth("add-credits", { userId, credits: amount })
    } catch (error) {
        console.error("refund failed:", error.message)
    }
}
