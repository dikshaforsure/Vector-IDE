import { api } from "../utils/axios"

const failure=(error,fallback)=>({error:error.response?.data?.message || fallback})

export const createPayment=async (plan) => {
    try {
        const {data}=await api.post("/api/payment/create",{plan},{quiet:true})
        return data
    } catch (error) {
        console.log(error)
        return failure(error,"Couldn't start the payment. Try again.")
    }
}

export const verifyPayment=async (sessionId) => {
    try {
        const {data}=await api.post("/api/payment/verify",{sessionId},{quiet:true})
        return data
    } catch (error) {
        console.log(error)
        return failure(error,"Couldn't confirm the payment yet. Refresh this page to try again.")
    }
}
