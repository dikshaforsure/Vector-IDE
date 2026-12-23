import { fail } from "../../shared/http/errors.js"
import redis from "../../shared/redis/redis.js"

export const protect=async (req,res,next) => {
    try {
        const sessionId=req.cookies?.session
        if(!sessionId){
            return res.status(401).json({message:"unauthorized"})
        }

        const result=await redis.get(`session:${sessionId}`)
         if(!result){
            return res.status(401).json({message:"session not found"})
        }
        const data=JSON.parse(result)
        req.user=data
        next()
    } catch (error) {
        return fail(res,"protect middleware error",error)
    }
}