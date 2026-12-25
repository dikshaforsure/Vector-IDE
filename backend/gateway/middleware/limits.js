import { ipKeyGenerator, rateLimit } from "express-rate-limit"

// Logged-in users are counted by account. Others are counted by address.
const keyGenerator = (req) => req.user?._id || ipKeyGenerator(req.ip)

const limit = (perMinute, message) => rateLimit({
    windowMs: 60 * 1000,
    limit: perMinute,
    keyGenerator,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: { message }
})

export const loginLimit = limit(10, "Too many login attempts. Wait a minute and try again.")
export const aiLimit = limit(10, "You're sending messages too quickly. Wait a minute and try again.")
export const publicLimit = limit(60, "Too many requests. Wait a minute and try again.")
export const apiLimit = limit(300, "Too many requests. Wait a minute and try again.")
