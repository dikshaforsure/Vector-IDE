import "dotenv/config"
import dns from "dns"
import express from "express"
import cookieParser from "cookie-parser"
import { connectDb } from "./config/db.js"
import { defaultBody, errorHandler } from "../../shared/http/errors.js"
import router from "./routes/auth.route.js"
// Some local networks cannot resolve MongoDB SRV records, so use public DNS in development.
if (process.env.NODE_ENV !== "production") dns.setServers(["8.8.8.8", "8.8.4.4"]);
const port =process.env.PORT || 8001

const app=express()
app.use(express.json({limit:"200kb"}))
app.use(defaultBody)
app.use(cookieParser())

app.use("/",router)
app.get("/",(req,res)=>{
  res.json({"message":"hello from auth"})
})

app.use(errorHandler)

app.listen(port,process.env.HOST || "0.0.0.0",()=>{
    connectDb()
    console.log(`auth started at ${port}`)
})