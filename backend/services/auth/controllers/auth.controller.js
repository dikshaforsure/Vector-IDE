import { fail } from "../../../shared/http/errors.js"
import { app } from "../config/firebase.js"
import { getAuth } from "firebase-admin/auth"
import User from "../models/user.model.js"
import Session from "../models/session.model.js"
import crypto from "crypto"

const SESSION_SECONDS = 7 * 24 * 60 * 60

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax"
})

const hash = (sessionId) => crypto.createHash("sha256").update(sessionId).digest("hex")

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
    await Session.create({
      _id: hash(sessionId),
      user: user._id,
      expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000)
    })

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
      await Session.deleteOne({ _id: hash(sessionId) })
    }
    res.clearCookie("session", cookieOptions())
    return res.status(200).json({ message: "Logout successfully" })

  } catch (error) {
    return fail(res,"logout error",error)
  }
}


// Internal: called by the gateway and the terminal, never exposed by the gateway.
export const getSession = async (req, res) => {
  try {
    const sessionId = decodeURIComponent(req.headers["x-session-id"] || "")
    const session = await Session.findOne({ _id: hash(sessionId), expiresAt: { $gt: new Date() } })
      .populate("user", "name email avatar credits")
    if (!session?.user) {
      return res.status(401).json({ message: "session not found" })
    }
    return res.status(200).json(session.user)
  } catch (error) {
    return fail(res,"get session error",error)
  }
}

// Internal: called by the AI service, never exposed by the gateway.
export const getCredits = async (req, res) => {
  try {
    const { userId } = req.body
    const user = typeof userId === "string" && await User.findById(userId, "credits").lean()
    if (!user) {
      return res.status(404).json({ message: "user not found" })
    }
    return res.status(200).json({ credits: user.credits })
  } catch (error) {
    return fail(res,"get credits",error)
  }
}

// Internal: called by the AI service after each reply, never exposed by the gateway.
// Takes at most what the user has left. One update, so charges at the same time can't overlap.
export const chargeCredits = async (req, res) => {
  try {
    const { userId, amount } = req.body
    if (typeof userId !== "string" || !validAmount(amount)) {
      return res.status(400).json({ message: "userId and a positive amount are required" })
    }
    const before = await User.findOneAndUpdate(
      { _id: userId },
      [{ $set: { credits: { $max: [0, { $subtract: ["$credits", amount] }] } } }],
      { returnDocument: "before", updatePipeline: true }
    )
    if (!before) {
      return res.status(404).json({ message: "user not found" })
    }
    return res.status(200).json({ charged: Math.min(before.credits, amount) })
  } catch (error) {
    return fail(res,"charge credits",error)
  }
}

// Internal: called by the payment and AI services, never exposed by the gateway.
export const addCredits = async (req, res) => {
  try {
    const { userId, credits } = req.body
    if (typeof userId !== "string" || !validAmount(credits)) {
      return res.status(400).json({ message: "userId and a positive amount are required" })
    }
    const user = await User.findByIdAndUpdate(userId, { $inc: { credits } }, { returnDocument: "after" })
    if (!user) {
      return res.status(404).json({ message: "user not found" })
    }
    return res.status(200).json({ credits: user.credits })
  } catch (error) {
    return fail(res,"add credits",error)
  }
}
