import express from "express"
import { createCheckout, verify } from "../controllers/payment.controllers.js"

const router=express.Router()

router.post("/create",createCheckout)
router.post("/verify",verify)
export default router