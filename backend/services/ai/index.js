import "dotenv/config"
import express from "express"
import { defaultBody, errorHandler } from "../../shared/http/errors.js"
import router from "./routes/ai.routes.js"

const port =process.env.PORT || 8004

const app=express()
app.use(express.json({limit:"200kb"}))
app.use(defaultBody)
app.use("/",router)
app.get("/",(req,res)=>{
  res.json({"message":"hello from ai service"})
})

app.use(errorHandler)

app.listen(port,process.env.HOST || "0.0.0.0",()=>{
    console.log(`ai service started at ${port}`)
})