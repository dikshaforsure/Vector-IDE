import mongoose from "mongoose"

// The saved chat. The AI's memory is read from here, never from the browser, so it can't be faked.
const messageSchema=new mongoose.Schema({
    projectId:{ type:String, required:true },
    userId:{ type:String, required:true },
    // "tool" and "notice" lines are only shown to the user.
    role:{ type:String, enum:["user","assistant","tool","notice","plan"], required:true },
    content:{ type:String, default:"" },
    toolType:String,
    planId:String
},{timestamps:true})

messageSchema.index({projectId:1,userId:1,createdAt:-1})

const Message=mongoose.model("Message",messageSchema)
export default Message
