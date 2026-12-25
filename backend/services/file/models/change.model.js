import mongoose from "mongoose"

// One change to one file. Used for the project's history and for undo.
const changeSchema=new mongoose.Schema({
    projectId:{ type:mongoose.Schema.Types.ObjectId, required:true },
    owner:{ type:mongoose.Schema.Types.ObjectId, required:true },
    // Changes made together, such as one AI task, share a batch and are undone together.
    batch:{ type:String, required:true },
    actor:{ type:String, enum:["ai","student"], required:true },
    action:{ type:String, enum:["created","updated","renamed","deleted"], required:true },
    // More than one only when a folder is deleted with everything in it.
    fileIds:{ type:[mongoose.Schema.Types.ObjectId], required:true },
    name:{ type:String, required:true },
    type:{ type:String, enum:["file","folder"], required:true },
    linesAdded:{ type:Number, default:0 },
    linesRemoved:{ type:Number, default:0 },
    // What undo puts back. Missing when it is too old or too large to keep.
    before:{ type:String },
    beforeName:{ type:String },
    undoable:{ type:Boolean, default:true },
    undone:{ type:Boolean, default:false }
},{timestamps:true})

changeSchema.index({projectId:1,owner:1,createdAt:-1})

const Change=mongoose.model("Change",changeSchema)
export default Change
