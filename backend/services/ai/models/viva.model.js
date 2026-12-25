import mongoose from "mongoose"

const vivaSchema=new mongoose.Schema({
    projectId:{ type:String, required:true },
    userId:{ type:String, required:true },
    questions:[{
        _id:false,
        question:String,
        file:String,
        // Only for marking. Never sent to the browser before the question is answered.
        expected:String,
        attempts:{ type:Number, default:0 },
        answer:String,
        result:{ type:String, enum:["understood","partly","not yet"] },
        feedback:String
    }]
},{timestamps:true})

vivaSchema.index({projectId:1,userId:1,createdAt:-1})

const Viva=mongoose.model("Viva",vivaSchema)
export default Viva
