import axios from "axios"

// Throws if the credits could not be deducted, so callers never do paid work for free.
export const deductCredits=async ({userId,amount}) => {
    const {data}=await axios.post(`${process.env.AUTH_SERVICE}/user/deduct-credits`,{userId,amount})
    return data
}

export const refundCredits=async ({userId,amount}) => {
    try {
        await axios.post(`${process.env.AUTH_SERVICE}/user/add-credits`,{userId,credits:amount})
    } catch (error) {
        console.error("refund failed:",error.message)
    }
}
