import Redis from "ioredis"

const redis=new Redis(process.env.REDIS_URL)

redis.on("connect",()=>{
    console.log("redis connected")
})

redis.on("error",(error)=>{
    console.log("redis error",error.message)
})

export default redis
