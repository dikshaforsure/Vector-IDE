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

const refreshSession = async (user) => {
  const sessionId = await redis.get(`user-session-${user._id}`)
  if (!sessionId) return
  // XX: never recreate a session the user already logged out of.
  await redis.set(`session-${sessionId}`, sessionData(user), "EX", SESSION_SECONDS, "XX")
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
    await redis.set(`user-session-${user._id}`, sessionId, "EX", SESSION_SECONDS)
    await redis.set(`session-${sessionId}`, sessionData(user), "EX", SESSION_SECONDS)

    res.cookie("session", sessionId, { ...cookieOptions(), maxAge: SESSION_SECONDS * 1000 })
    return res.status(200).json(user)
  } catch (error) {
    return res.status(500).json({ message: `login error ${error}` })
  }
}

export const logout = async (req, res) => {
  try {
    const sessionId = req.cookies?.session
    if (sessionId) {
      await redis.del(`session-${sessionId}`)
    }
    res.clearCookie("session", cookieOptions())
    return res.status(200).json({ message: "Logout successfully" })

  } catch (error) {
    return res.status(500).json({ message: `logout error ${error}` })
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
    await refreshSession(user)
    return res.status(200).json({ credits: user.credits })
  } catch (error) {
    return res.status(500).json({ message: `deduct credits ${error}` })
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
    return res.status(500).json({ message: `add credits ${error}` })
  }
  // The credits are saved; a stale session must not make the caller retry.
  await refreshSession(user).catch((error) => console.log("session refresh failed", error.message))
  return res.status(200).json({ credits: user.credits })
}
