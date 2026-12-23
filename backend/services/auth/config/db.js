import mongoose from "mongoose"

const RETRY_SECONDS=10

// Keeps trying, because free database clusters can be paused or slow to wake up.
export const connectDb=async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI)
        console.log("db connected")
    } catch (error) {
        console.error(`db connection failed, retrying in ${RETRY_SECONDS}s:`,error.message)
        setTimeout(connectDb,RETRY_SECONDS*1000)
    }
}
