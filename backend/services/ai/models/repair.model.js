import mongoose from "mongoose"

// Lets the preview report errors after a paid task, a limited number of times.
const repairSchema=new mongoose.Schema({
    // The task's batch, so undo also removes its repairs.
    _id:String,
    userId:{ type:String, required:true },
    projectId:{ type:String, required:true },
    left:{ type:Number, required:true },
    createdAt:{ type:Date, default:Date.now, expires:1800 }
})

const Repair=mongoose.model("Repair",repairSchema)
export default Repair
