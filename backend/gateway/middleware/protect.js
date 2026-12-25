import { fail } from "../../shared/http/errors.js"

const authService=process.env.AUTH_SERVICE || "http://localhost:8001"

export const protect=async (req,res,next) => {
    try {
        const sessionId=req.cookies?.session
        if(!sessionId){
            return res.status(401).json({message:"unauthorized"})
        }

        const response=await fetch(`${authService}/session`,{
            headers:{"x-session-id":encodeURIComponent(sessionId)},
            signal:AbortSignal.timeout(15000)
        })
        if(response.status===401){
            return res.status(401).json({message:"session not found"})
        }
        if(!response.ok){
            throw new Error(`auth service answered ${response.status}`)
        }
        req.user=await response.json()
        next()
    } catch (error) {
        return fail(res,"protect middleware error",error)
    }
}
