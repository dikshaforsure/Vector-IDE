import mongoose from "mongoose"

// A plan the AI proposed. It may only build after the student approves it.
const planSchema=new mongoose.Schema({
    projectId:{ type:String, required:true },
    userId:{ type:String, required:true },
    request:{ type:String, required:true },
    summary:{ type:String, required:true },
    // The AI's guess of the work, used to estimate the credits.
    size:String,
    features:[String],
    steps:[String],
    decisions:[{
        _id:false,
        question:String,
        options:[{ _id:false, name:String, why:String }],
        suggested:String,
        // Filled in by the student.
        chosen:String,
        reason:String
    }],
    status:{ type:String, enum:["proposed","approved"], default:"proposed" },
    // How often a build was started, because a build that fails may be tried again for free.
    attempts:{ type:Number, default:0 },
    approvedAt:Date
},{timestamps:true})

planSchema.index({projectId:1,userId:1,status:1})

const Plan=mongoose.model("Plan",planSchema)
export default Plan
