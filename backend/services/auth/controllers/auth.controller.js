import { fail } from "../../../shared/http/errors.js"
import { app } from "../config/firebase.js"
import { getAuth } from "firebase-admin/auth"
import User from "../models/user.model.js"
import crypto from "crypto"
import redis from "../../../shared/redis/redis.js"

const SESSION_SECONDS = 7 * 24 * 60 * 60

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax"
})

const sessionData = (user) => JSON.stringify({
  name: user.name,
  _id: user._id,
  email: user.email,
  avatar: user.avatar,
  credits: user.credits
})

const sessionKey = (sessionId) => `session:${sessionId}`
const userSessionsKey = (userId) => `user-sessions:${userId}`

// Updates the copy of the user held by every device they are logged in on.
const refreshSessions = async (user) => {
  const sessionIds = await redis.smembers(userSessionsKey(user._id))
  await Promise.all(sessionIds.map(async (sessionId) => {
    // XX: never recreate a session that expired or was logged out.
    const updated = await redis.set(sessionKey(sessionId), sessionData(user), "KEEPTTL", "XX")
    if (!updated) await redis.srem(userSessionsKey(user._id), sessionId)
  }))
}

const validAmount = (value) => Number.isInteger(value) && value > 0

export const login = async (req, res) => {
  const token = req.body?.token
  if (typeof token !== "string" || !token) {
    return res.status(400).json({ message: "token is required" })
  }

  let decoded
  try {
    decoded = await getAuth(app).verifyIdToken(token)
  } catch (error) {
    console.log("login rejected", error.code || error.message)
    return res.status(401).json({ message: "invalid login token" })
  }

  if (!decoded.email) {
    return res.status(400).json({ message: "Your account needs an email address." })
  }

  try {
    let user = await User.findOne({
      firebaseUid: decoded.uid
    })

    if (!user) {
      user = await User.create({
        firebaseUid: decoded.uid,
        name: decoded.name || decoded.email,
        email: decoded.email,
        avatar: decoded.picture
      })
    }

    const sessionId = crypto.randomUUID()
    await redis.set(sessionKey(sessionId), sessionData(user), "EX", SESSION_SECONDS)
    await redis.sadd(userSessionsKey(user._id), sessionId)
    await redis.expire(userSessionsKey(user._id), SESSION_SECONDS)

    res.cookie("session", sessionId, { ...cookieOptions(), maxAge: SESSION_SECONDS * 1000 })
    return res.status(200).json(user)
  } catch (error) {
    return fail(res,"login error",error)
  }
}

export const logout = async (req, res) => {
  try {
    const sessionId = req.cookies?.session
    if (sessionId) {
      await redis.del(sessionKey(sessionId))
    }
    res.clearCookie("session", cookieOptions())
    return res.status(200).json({ message: "Logout successfully" })

  } catch (error) {
    return fail(res,"logout error",error)
  }
}


// Internal: called by the AI service, never exposed by the gateway.
export const deductCredits = async (req, res) => {
  try {
    const { userId, amount } = req.body
    if (typeof userId !== "string" || !validAmount(amount)) {
      return res.status(400).json({ message: "userId and a positive amount are required" })
    }
    const user = await User.findOneAndUpdate(
      { _id: userId, credits: { $gte: amount } },
      { $inc: { credits: -amount } },
      { returnDocument: "after" }
    )

    if (!user) {
      return res.status(402).json({ message: "insufficient credits" })
    }
    // The credits are already spent; a stale session must not fail the request.
    await refreshSessions(user).catch((error) => console.error("session refresh failed", error.message))
    return res.status(200).json({ credits: user.credits })
  } catch (error) {
    return fail(res,"deduct credits",error)
  }
}

// Internal: called by the payment service, never exposed by the gateway.
export const addCredits = async (req, res) => {
  let user
  try {
    const { userId, credits } = req.body
    if (typeof userId !== "string" || !validAmount(credits)) {
      return res.status(400).json({ message: "userId and a positive amount are required" })
    }
    user = await User.findByIdAndUpdate(userId, { $inc: { credits } }, { returnDocument: "after" })
    if (!user) {
      return res.status(404).json({ message: "user not found" })
    }
  } catch (error) {
    return fail(res,"add credits",error)
  }
  // The credits are saved; a stale session must not make the caller retry.
  await refreshSessions(user).catch((error) => console.log("session refresh failed", error.message))
  return res.status(200).json({ credits: user.credits })
}
