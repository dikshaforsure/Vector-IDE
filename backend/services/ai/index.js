import "dotenv/config"
import express from "express"
import router from "./routes/ai.routes.js"

const port =process.env.PORT || 8004

const app=express()
app.use(express.json())
app.use("/",router)
app.get("/",(req,res)=>{
  res.json({"message":"hello from ai service"})
})

app.listen(port,process.env.HOST || "0.0.0.0",()=>{
    console.log(`ai service started at ${port}`)
})