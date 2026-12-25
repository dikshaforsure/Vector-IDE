import crypto from "crypto"
import Change from "../models/change.model.js"

// Written by the app itself, so it is not part of the student's or the AI's work.
export const DOCUMENT="PROJECT.md"

const KEEP_UNDO=60
const KEEP_CHANGES=500
const MAX_BEFORE=200*1024
// Saves of one file close together are one piece of work.
const MERGE_MS=10*60*1000

const lines=(text)=>text?text.split("\n").filter((line)=>line.trim()):[]

// Counts lines that are in one version and not in the other.
const missingFrom=(left,right)=>{
    const counts=new Map()
    for(const line of right) counts.set(line,(counts.get(line) || 0)+1)
    let missing=0
    for(const line of left){
        const count=counts.get(line) || 0
        if(count) counts.set(line,count-1)
        else missing++
    }
    return missing
}

export const countLines=(before,after)=>{
    const old=lines(before)
    const now=lines(after)
    return {linesAdded:missingFrom(now,old),linesRemoved:missingFrom(old,now)}
}

const isDocument=(file)=>file.name===DOCUMENT && file.type==="file"

// The gateway removes these headers from outside requests, so only the AI service can set them.
export const authorOf=(req)=>{
    const actor=req.headers["x-actor"]
    return {
        actor:actor==="ai" || actor==="app"?actor:"student",
        batch:req.headers["x-batch"] || crypto.randomUUID()
    }
}

export const record=async (req,file,action,{before,after,beforeName,fileIds}={})=>{
    const {actor,batch}=authorOf(req)
    if(actor==="app" || isDocument(file)) return
    try {
        const scope={projectId:file.projectId,owner:file.owner}
        if(action==="updated" && actor==="student"){
            const last=await Change.findOne(scope).sort({createdAt:-1})
            const same=last && last.actor==="student" && last.action==="updated" && !last.undone && last.undoable
                && String(last.fileIds[0])===String(file._id) && Date.now()-last.createdAt<MERGE_MS
            if(same){
                Object.assign(last,countLines(last.before,after))
                await last.save()
                return
            }
        }
        const tooLarge=before!==undefined && Buffer.byteLength(before)>MAX_BEFORE
        await Change.create({
            ...scope,batch,actor,action,
            fileIds:fileIds || [file._id],
            name:file.name,type:file.type,
            ...(file.type==="file" && action!=="renamed" && countLines(before,after)),
            before:tooLarge?undefined:before,
            beforeName,
            undoable:!tooLarge
        })
        // Free database space is small, so only recent changes keep their old content.
        const old=await Change.find(scope).sort({createdAt:-1}).skip(KEEP_UNDO).limit(1).select("createdAt")
        if(old.length) await Change.updateMany({...scope,createdAt:{$lte:old[0].createdAt},undoable:true},{$unset:{before:1},undoable:false})
        const oldest=await Change.find(scope).sort({createdAt:-1}).skip(KEEP_CHANGES).limit(1).select("createdAt")
        if(oldest.length) await Change.deleteMany({...scope,createdAt:{$lte:oldest[0].createdAt}})
    } catch (error) {
        // The file itself is saved, so a missing history entry must not fail the request.
        console.error("history was not recorded:",error.message)
    }
}
