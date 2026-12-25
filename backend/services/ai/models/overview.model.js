import mongoose from "mongoose"

// The AI's description of the project, shown in PROJECT.md.
const overviewSchema=new mongoose.Schema({
    projectId:{ type:String, required:true },
    userId:{ type:String, required:true },
    purpose:String,
    howItWorks:[String],
    files:[{ _id:false, name:String, purpose:String }],
    limits:[String],
    tasks:[String]
},{timestamps:true})

overviewSchema.index({projectId:1,userId:1},{unique:true})

const Overview=mongoose.model("Overview",overviewSchema)
export default Overview
