import razorpay from "../config/razorpay.js"
import Payment from "../models/payment.model.js"
import crypto from "crypto"
import { addCredits } from "../utils/updateCredits.js"
const Plans = {
    pro: {
        name: "Pro",
        amount: 29900,
        credits: 500,
    },

    team: {
        name: "Team",
        amount: 79900,
        credits: 2000,
    },
}


export const createOrder = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(400).json({ "message": "userid is not found" })
        }
        const { plan } = req.body
        const selectedPlan = Plans[plan]
        if (!selectedPlan) {
            return res.status(400).json({ "message": "plan is not found" })
        }

        const order = await razorpay.orders.create({
            amount: selectedPlan.amount,
            currency: "INR",
            receipt: `receipt-${Date.now()}`,
            notes: { userId, plan }
        })

        const payment = await Payment.create({
            userId,
            plan,
            credits:selectedPlan.credits,
            amount: selectedPlan.amount,
            razorpayOrderId: order.id,
            currency: "INR",
            status: "created"
        })

        return res.status(201).json({
            order: {
                id: order.id,
                amount: order.amount,
                currency: order.currency
            },
            plan: {
                name: selectedPlan.name,
                credits: selectedPlan.credits
            },
            key_id: process.env.RAZORPAY_KEY_ID
        })

    } catch (error) {
        return res.status(500).json({ message: `create order error ${error}` })
    }
}

export const verify = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(400).json({ "message": "userid is not found" })
        }
        const {razorpay_order_id,razorpay_payment_id,razorpay_signature}=req.body
        if([razorpay_order_id,razorpay_payment_id,razorpay_signature].some((value)=>typeof value!=="string" || !value)){
             return res.status(400).json({ message:"razorpay_order_id,razorpay_payment_id,razorpay_signature not found" })
        }

        const payment=await Payment.findOne({
            razorpayOrderId:razorpay_order_id,
            userId
        })

        if(!payment){
            return res.status(400).json({ "message": "payment is not found" })
        }

        if(payment.status=="paid"){
            return res.status(400).json({ "message": "payment is already Verified" })
        }

        const generatedSignature=crypto.createHmac("sha256",process.env.RAZORPAY_KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex")
        const expected=Buffer.from(generatedSignature)
        const received=Buffer.from(razorpay_signature)
        if(expected.length!==received.length || !crypto.timingSafeEqual(expected,received)){
            return res.status(400).json({ "message": "invaild payment signature" })
        }

        // Claim the payment first so two simultaneous requests cannot add credits twice.
        const claimed=await Payment.findOneAndUpdate(
            {_id:payment._id,status:{$ne:"paid"}},
            {status:"paid",razorpayPaymentId:razorpay_payment_id}
        )
        if(!claimed){
            return res.status(400).json({ "message": "payment is already Verified" })
        }

        const data=await addCredits({userId,credits:payment.credits})
        if(!data){
            // Release the claim so verification can be retried.
            await Payment.updateOne({_id:payment._id},{status:"created"})
            return res.status(502).json({ message:"payment received but credits could not be added, please retry" })
        }

       return res.status(200).json({
           message:"payment verified"
        })
          

    } catch (error) {
     return res.status(500).json({ message: `verify payment error ${error}` })
    }
}

