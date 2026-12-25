import mongoose from "mongoose"

// A copy of a project that anyone with the link can open. Later edits stay private until the
// student publishes again.
const publicationSchema=new mongoose.Schema({
    // The unguessable last part of the link.
    _id:String,
    projectId:{ type:mongoose.Schema.Types.ObjectId, required:true, unique:true },
    owner:{ type:mongoose.Schema.Types.ObjectId, required:true },
    title:{ type:String, required:true },
    author:{ type:String, default:"" },
    files:[{ _id:false, path:String, content:String }],
    show:{ document:Boolean, history:Boolean, viva:Boolean },
    document:String,
    history:[{ _id:false, date:Date, batch:String, actor:String, action:String, name:String, linesAdded:Number, linesRemoved:Number }],
    viva:[{ _id:false, question:String, answer:String, result:String }],
    vivaDate:Date,
    // Hashed visitors who reported it. Enough reports hide it until an admin has looked.
    reports:[String],
    hidden:{ type:Boolean, default:false },
    publishedAt:{ type:Date, default:Date.now }
})

const Publication=mongoose.model("Publication",publicationSchema)
export default Publication
