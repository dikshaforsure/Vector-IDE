import mongoose from "mongoose"

// An AI task that was paused before the host's time limit, waiting for the app to continue it.
const runSchema=new mongoose.Schema({
    _id:String,
    userId:{ type:String, required:true },
    projectId:{ type:String, required:true },
    // LangChain messages as JSON, because their keys are not all valid in MongoDB.
    messages:{ type:String, required:true },
    steps:{ type:Number, required:true },
    stalled:{ type:Number, required:true },
    delivered:{ type:Boolean, required:true },
    // What the task may do, see startRun in the controller.
    task:{ type:mongoose.Schema.Types.Mixed, required:true },
    // MongoDB deletes the task an hour after it was paused.
    createdAt:{ type:Date, default:Date.now, expires:3600 }
})

const Run=mongoose.model("Run",runSchema)
export default Run
