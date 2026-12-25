import mongoose from "mongoose"

const sessionSchema=new mongoose.Schema({
    // A hash of the cookie's value, so reading the database is not enough to log in as someone.
    _id:String,
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    // MongoDB deletes the session once this date has passed.
    expiresAt:{
        type:Date,
        required:true,
        expires:0
    }
})

const Session=mongoose.model("Session",sessionSchema)
export default Session
