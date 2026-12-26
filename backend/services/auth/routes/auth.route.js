import express from "express"
import { addCredits, chargeCredits, getCredits, getSession, login, logout } from "../controllers/auth.controller.js"

const router=express.Router()

router.post("/login",login)
router.post("/logout",logout)
router.get("/session",getSession)
router.post("/user/credits",getCredits)
router.post("/user/charge-credits",chargeCredits)
router.post("/user/add-credits",addCredits)

export default router