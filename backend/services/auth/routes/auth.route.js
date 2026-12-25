import express from "express"
import { addCredits, deductCredits, getSession, login, logout } from "../controllers/auth.controller.js"

const router=express.Router()

router.post("/login",login)
router.post("/logout",logout)
router.get("/session",getSession)
router.post("/user/deduct-credits",deductCredits)
router.post("/user/add-credits",addCredits)

export default router