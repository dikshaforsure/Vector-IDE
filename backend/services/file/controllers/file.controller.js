import { fail } from "../../../shared/http/errors.js"
import File from "../models/file.model.js"
import Change from "../models/change.model.js"
import { buildTree } from "../utils/buildTree.js"
import { record } from "../utils/history.js"

// Rejects objects, which MongoDB would treat as query operators.
const isText=(...values)=>values.every((value)=>typeof value==="string" && value)

const MAX_FILES=500
const MAX_CONTENT=1024*1024

// Names become real paths in the terminal and the preview, so they can't contain separators.
const validName=(name)=>isText(name) && name.length<=255 && name!=="." && name!==".." && !/[\/\\\0]/.test(name)

const extensionOf=(name)=>name.includes(".")?name.split(".").pop():""

const nameTaken=({projectId,parentId,name,except})=>File.exists({
    projectId,parentId,name,isDeleted:false,_id:{$ne:except}
})

// Counted per owner, so nobody can use up another user's space.
const isFull=async ({projectId,userId})=>await File.countDocuments({projectId,owner:userId,isDeleted:false})>=MAX_FILES

const ownsFolder=({parentId,projectId,userId})=>File.exists({
    _id:parentId,
    projectId,
    owner:userId,
    type:"folder",
    isDeleted:false
})

export const createRootFolder=async (req,res)=>{
    try {
        const {projectId,projectName}=req.body
        const userId=req.headers["x-user-id"]
        if(!isText(projectId,projectName)){
            return res.status(400).json({message:"projectId and name is required!"})
        }
       
        const existingRootFolder=await File.findOne({
            projectId,
            owner:userId,
            parentId:null,
            isDeleted:false
        })

        if(existingRootFolder){
            return res.status(400).json({message:"root folder already exist"})
        }

        const rootFolder=await File.create({
            owner:userId,
            name:projectName,
            projectId,
            type:"folder",
            parentId:null
        })

        return res.status(201).json(rootFolder)

    } catch (error) {
         return fail(res,"create root folder error",error)
    }
}

export const createFolder= async (req,res)=>{
    try {
        const {projectId,name,parentId}=req.body
        const userId=req.headers["x-user-id"]
        if(!isText(projectId,name,parentId)){
            return res.status(400).json({message:"projectId,parentId and name are required!"})
        }
        if(!validName(name)){
            return res.status(400).json({message:"That name isn't allowed."})
        }
        if(await isFull({projectId,userId})){
            return res.status(403).json({message:`A project can have up to ${MAX_FILES} files and folders.`})
        }

        if(!await ownsFolder({parentId,projectId,userId})){
            return res.status(404).json({message:"parent folder not found"})
        }
       
        const exist=await File.findOne({
            name,
            projectId,
            parentId,
            isDeleted:false
        })

        if(exist){
            return res.status(400).json({message:"folder already exist"})
        }

        const folder=await File.create({
            owner:userId,
            name,
            projectId,
            type:"folder",
            parentId
        })

        await record(req,folder,"created")
        return res.status(201).json(folder)

    } catch (error) {
         return fail(res,"create folder error",error)
    }
}

export const createFile= async (req,res)=>{
    try {
        const {projectId,name,parentId,content="",language="plaintext"}=req.body
        const userId=req.headers["x-user-id"]
        if(!isText(projectId,name,parentId)){
            return res.status(400).json({message:"projectId,parentId and name are required!"})
        }
        if(!validName(name)){
            return res.status(400).json({message:"That name isn't allowed."})
        }
        if(await isFull({projectId,userId})){
            return res.status(403).json({message:`A project can have up to ${MAX_FILES} files and folders.`})
        }

        if(!await ownsFolder({parentId,projectId,userId})){
            return res.status(404).json({message:"parent folder not found"})
        }
       
        const exist=await File.findOne({
            name,
            projectId,
            parentId,
            isDeleted:false
        })

        if(exist){
            return res.status(400).json({message:"file already exist"})
        }
        if(typeof content!=="string" || Buffer.byteLength(content)>MAX_CONTENT){
            return res.status(413).json({message:"Files can be up to 1 MB."})
        }

        const file=await File.create({
            owner:userId,
            name,
            projectId,
            type:"file",
            language,
            content,
            extension:extensionOf(name),
            size:Buffer.byteLength(content),
            parentId:parentId || null
        })

        await record(req,file,"created",{before:"",after:content})
        return res.status(201).json(file)

    } catch (error) {
         return fail(res,"create file error",error)
    }
}


export const updateFile=async (req,res)=>{
    try {
        const {name,content}=req.body
        const userId=req.headers["x-user-id"]
        
        
       
        const file=await File.findOne({
            _id:req.params.id,
             owner:userId,
            isDeleted:false
        })

        if(!file){
            return res.status(400).json({message:"file not found"})
        }

        const oldName=file.name
        const oldContent=file.content
        if(name!==undefined && name!==file.name){
            if(!validName(name)){
                return res.status(400).json({message:"That name isn't allowed."})
            }
            if(await nameTaken({projectId:file.projectId,parentId:file.parentId,name,except:file._id})){
                return res.status(409).json({message:"That name is already used in this folder."})
            }
            file.name=name
            file.extension=extensionOf(name)
        }

        if(content!==undefined && file.type==="file"){
            if(typeof content!=="string" || Buffer.byteLength(content)>MAX_CONTENT){
                return res.status(413).json({message:"Files can be up to 1 MB."})
            }
            file.content=content
            file.size=Buffer.byteLength(content)
        }

        await file.save()
        if(file.name!==oldName) await record(req,file,"renamed",{beforeName:oldName})
        if(file.content!==oldContent) await record(req,file,"updated",{before:oldContent,after:file.content})


        return res.status(200).json(file)

    } catch (error) {
         return fail(res,"update file error",error)
    }
}

export const deleteFile=async (req,res)=>{
    try {

        const userId=req.headers["x-user-id"]
        
        const file=await File.findOne({
            _id:req.params.id,
            owner:userId,
            isDeleted:false
        })

        if(!file){
            return res.status(404).json({message:"file not found"})
        }
        if(!file.parentId){
            return res.status(400).json({message:"The root folder can't be deleted."})
        }

        // Deleting a folder deletes everything inside it, one level at a time.
        const ids=[file._id]
        let parents=file.type==="folder"?[file._id]:[]
        while(parents.length){
            const children=await File.find({parentId:{$in:parents},owner:userId,isDeleted:false}).select("_id type")
            ids.push(...children.map((child)=>child._id))
            parents=children.filter((child)=>child.type==="folder").map((child)=>child._id)
        }
        await File.updateMany({_id:{$in:ids}},{isDeleted:true})
        await record(req,file,"deleted",{after:"",before:file.type==="file"?file.content:undefined,fileIds:ids})

       
        return res.status(200).json(file)

    } catch (error) {
         return fail(res,"delete file error",error)
    }
}

export const getFile=async (req,res) => {
    try {
        const userId=req.headers["x-user-id"]      
       
        const file=await File.findOne({
            _id:req.params.id,
             owner:userId,
            isDeleted:false
        })

        if(!file){
            return res.status(400).json({message:"file not found"})
        }

        return res.status(200).json(file)

    } catch (error) {
         return fail(res,"get file error",error)
    }
}


export const getTree=async (req,res) => {
    try {
        const userId=req.headers["x-user-id"]      
         const {projectId}=req.params
        const files=await File.find({
            projectId,
            owner:userId,
            isDeleted:false
        }).sort({
            type:-1,
            name:1
        })


      const tree= buildTree(files)
     

        return res.status(200).json(tree)

    } catch (error) {
         return fail(res,"get tree error",error)
    }
}

// Internal: called by the project service after it deletes a project.
export const deleteProjectFiles=async (req,res) => {
    try {
        const owned={projectId:req.params.projectId,owner:req.headers["x-user-id"]}
        await File.deleteMany(owned)
        await Change.deleteMany(owned)
        return res.status(200).json({message:"files deleted"})
    } catch (error) {
        return fail(res,"delete project files",error)
    }
}

export const getChanges=async (req,res) => {
    try {
        const changes=await Change.find({projectId:req.params.projectId,owner:req.headers["x-user-id"]})
            .sort({createdAt:-1}).select("-before -fileIds -owner").lean()
        return res.status(200).json(changes)
    } catch (error) {
        return fail(res,"get changes",error)
    }
}

// Puts files back as they were before one batch of changes.
export const undoChanges=async (req,res) => {
    try {
        const {projectId}=req.params
        const owner=req.headers["x-user-id"]
        const {batch}=req.body
        if(!isText(batch)) return res.status(400).json({message:"batch is required"})
        const scope={projectId,owner}

        const changes=await Change.find({...scope,batch,undone:false}).sort({createdAt:-1,_id:-1})
        if(!changes.length) return res.status(404).json({message:"There is nothing to undo."})
        if(changes.some((change)=>!change.undoable)){
            return res.status(409).json({message:"This change is too old or too large to undo."})
        }
        // Undoing an old change must never throw away newer work.
        const newer=await Change.findOne({
            ...scope,batch:{$ne:batch},undone:false,
            fileIds:{$in:changes.flatMap((change)=>change.fileIds)},
            createdAt:{$gt:changes.at(-1).createdAt}
        }).sort({createdAt:-1})
        if(newer) return res.status(409).json({message:`"${newer.name}" was changed later. Undo that change first.`})

        const created=changes.filter((change)=>change.action==="created").flatMap((change)=>change.fileIds)
        const others=await File.findOne({
            ...scope,parentId:{$in:created},_id:{$nin:changes.flatMap((change)=>change.fileIds)},isDeleted:false
        })
        if(others) return res.status(409).json({message:`"${others.name}" is inside a folder this would remove. Move or delete it first.`})

        for(const change of changes){
            const files={...scope,_id:{$in:change.fileIds}}
            if(change.action==="created") await File.updateMany(files,{isDeleted:true})
            if(change.action==="updated") await File.updateMany(files,{content:change.before || "",size:Buffer.byteLength(change.before || "")})
            if(change.action==="deleted" || change.action==="renamed"){
                const file=await File.findOne({...scope,_id:change.fileIds[0]})
                const name=change.beforeName || file?.name
                if(!file || await nameTaken({projectId,parentId:file.parentId,name,except:file._id})){
                    return res.status(409).json({message:`Another file is now called "${name}". Rename it first.`})
                }
                if(change.action==="deleted") await File.updateMany(files,{isDeleted:false})
                else await File.updateMany(files,{name,extension:extensionOf(name)})
            }
            change.undone=true
            change.before=undefined
            await change.save()
        }
        return res.status(200).json({undone:changes.length})
    } catch (error) {
        return fail(res,"undo changes",error)
    }
}
