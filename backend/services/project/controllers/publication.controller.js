import crypto from "crypto"
import { fail } from "../../../shared/http/errors.js"
import { hasSecret, hideSecrets, isSecretFile } from "../../../shared/security/secrets.js"
import Project from "../models/project.model.js"
import Publication from "../models/publication.model.js"

const DOCUMENT="PROJECT.md"
const MAX_SIZE=2*1024*1024
const MAX_HISTORY=200
const REPORTS_TO_HIDE=5
// No letters or digits that look alike, because links get read aloud and typed.
const ALPHABET="abcdefghjkmnpqrstuvwxyz23456789"

const newSlug=(name)=>{
    const words=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40) || "project"
    const random=Array.from({length:10},()=>ALPHABET[crypto.randomInt(ALPHABET.length)]).join("")
    return `${words}-${random}`
}

const read=async (service,path,userId,method="GET")=>{
    const response=await fetch(service+path,{method,headers:{"x-user-id":userId},signal:AbortSignal.timeout(20000)})
    if(!response.ok) throw new Error(`${path.split("/")[1]} answered ${response.status}`)
    return response.json()
}
const fileService=()=>process.env.FILE_SERVICE_URL || "http://localhost:8003"
const aiService=()=>process.env.AI_SERVICE || "http://localhost:8004"

const listFiles=(nodes,parent="")=>(nodes || []).flatMap((node)=>{
    const path=parent?`${parent}/${node.name}`:node.name
    return node.type==="file"?[{path,name:node.name,content:node.content || ""}]:listFiles(node.children,path)
})

const status=(publication)=>publication && {
    slug:publication._id,author:publication.author,show:publication.show,
    publishedAt:publication.publishedAt,hidden:publication.hidden
}

export const getPublication=async (req,res)=>{
    try {
        const publication=await Publication.findOne({projectId:req.params.id,owner:req.headers["x-user-id"]}).select("-files").lean()
        return res.status(200).json(status(publication))
    } catch (error) {
        return fail(res,"get publication",error)
    }
}

export const publish=async (req,res)=>{
    try {
        const owner=req.headers["x-user-id"]
        const projectId=req.params.id
        const project=await Project.findOne({_id:projectId,owner})
        if(!project) return res.status(404).json({message:"project not found"})

        const author=typeof req.body.author==="string"?req.body.author.trim().slice(0,60):""
        // Nothing extra is shared unless the student ticked it.
        const show={
            document:req.body.show?.document===true,
            history:req.body.show?.history===true,
            viva:req.body.show?.viva===true
        }

        if(show.document) await read(aiService(),`/document/${projectId}`,owner,"PUT")
        const [tree,changes,viva]=await Promise.all([
            read(fileService(),`/tree/${projectId}`,owner),
            show.history?read(fileService(),`/changes/${projectId}`,owner):[],
            show.viva?read(aiService(),`/viva/${projectId}`,owner):null
        ])
        const all=listFiles(tree[0]?.children).filter((file)=>!isSecretFile(file.name))
        const files=all.filter((file)=>file.path!==DOCUMENT)
        if(!files.some((file)=>file.name==="index.html")){
            return res.status(400).json({message:"This project can't run in a browser yet. It needs an index.html file."})
        }
        const leaking=files.find((file)=>hasSecret(file.content))
        if(leaking){
            return res.status(400).json({message:`"${leaking.path}" contains what looks like a private key or password. Remove it first, because everyone can read a shared project's code.`})
        }
        if(files.reduce((size,file)=>size+Buffer.byteLength(file.content),0)>MAX_SIZE){
            return res.status(413).json({message:"Shared projects can be up to 2 MB."})
        }

        // Numbers keep one AI task together on the page without showing its real ID.
        const batches=[...new Set(changes.map((change)=>change.batch))]
        const content={
            title:project.name,author,show,files:files.map(({path,content})=>({path,content})),
            document:show.document?hideSecrets(all.find((file)=>file.path===DOCUMENT)?.content):"",
            history:changes.filter((change)=>!change.undone).slice(0,MAX_HISTORY)
                .map(({createdAt,batch,actor,action,name,linesAdded,linesRemoved})=>({date:createdAt,batch:String(batches.indexOf(batch)+1),actor,action,name,linesAdded,linesRemoved})),
            viva:(viva?.questions || []).filter((item)=>item.result).map(({question,answer,result})=>({question,answer,result})),
            vivaDate:viva?.createdAt,
            publishedAt:new Date()
        }
        // The link stays the same when a project is published again.
        const publication=await Publication.findOneAndUpdate(
            {projectId,owner},
            {$set:content,$setOnInsert:{_id:newSlug(project.name)}},
            {upsert:true,returnDocument:"after"}
        )
        return res.status(200).json(status(publication))
    } catch (error) {
        return fail(res,"publish",error)
    }
}

export const unpublish=async (req,res)=>{
    try {
        const filter={projectId:req.params.id,owner:req.headers["x-user-id"]}
        const publication=await Publication.findOne(filter).select("hidden")
        // Otherwise a reported project could be published again under a new link.
        if(publication?.hidden) await Publication.updateOne(filter,{$set:{files:[],document:"",history:[],viva:[],author:""}})
        else await Publication.deleteOne(filter)
        return res.status(200).json({message:"unpublished"})
    } catch (error) {
        return fail(res,"unpublish",error)
    }
}

export const getShared=async (req,res)=>{
    try {
        const publication=await Publication.findOne({_id:String(req.params.slug),hidden:false}).lean()
        if(!publication) return res.status(404).json({message:"This project isn't shared."})
        const {title,author,files,show,document,history,viva,vivaDate,publishedAt}=publication
        return res.status(200).json({title,author,files,show,document,history,viva,vivaDate,publishedAt})
    } catch (error) {
        return fail(res,"get shared project",error)
    }
}

export const reportShared=async (req,res)=>{
    try {
        // Only a hash is kept, to count each visitor once without storing addresses.
        const visitor=crypto.createHash("sha256").update(`${req.params.slug}:${req.headers["x-visitor"] || ""}`).digest("hex")
        const publication=await Publication.findOneAndUpdate(
            {_id:String(req.params.slug),hidden:false},{$addToSet:{reports:visitor}},{returnDocument:"after"}
        ).select("reports")
        if(!publication) return res.status(404).json({message:"This project isn't shared."})
        console.warn(`shared project reported: ${publication._id} (${publication.reports.length})`)
        if(publication.reports.length>=REPORTS_TO_HIDE) await Publication.updateOne({_id:publication._id},{hidden:true})
        return res.status(200).json({message:"reported"})
    } catch (error) {
        return fail(res,"report shared project",error)
    }
}
