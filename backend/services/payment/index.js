import "dotenv/config"
import dns from "dns"
import express from "express"
import { connectDb } from "./config/db.js"
import { defaultBody, errorHandler } from "../../shared/http/errors.js"
import router from "./routes/payment.route.js"
import { webhook } from "./controllers/payment.controllers.js"

// Some local networks cannot resolve MongoDB SRV records, so use public DNS in development.
if (process.env.NODE_ENV !== "production") dns.setServers(["8.8.8.8", "8.8.4.4"]);
const port =process.env.PORT || 8006

const app=express()
// Stripe signs the exact bytes it sends, so this route must run before JSON parsing.
app.post("/webhook",express.raw({type:"application/json"}),webhook)
app.use(express.json({limit:"200kb"}))
app.use(defaultBody)
app.use("/",router)
app.get("/",(req,res)=>{
  res.json({"message":"hello from payment service"})
})

app.use(errorHandler)

app.listen(port,process.env.HOST || "0.0.0.0",()=>{
    connectDb()
    console.log(`payment service started at ${port}`)
})