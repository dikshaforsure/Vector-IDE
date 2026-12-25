import { fail } from "../../../shared/http/errors.js"
import Project from "../models/project.model.js"
import Publication from "../models/publication.model.js"

const MAX_PROJECTS=50

export const createProject=async (req,res) => {
    try {
      const userId=req.headers["x-user-id"]
      if(!userId){
        return res.status(401).json({message:"userid is required"})
      }

      const {description}=req.body
      const name=typeof req.body.name==="string"?req.body.name.trim():""
      if(!name){
        return res.status(400).json({message:"Give the project a name."})
      }
      if(await Project.countDocuments({owner:userId})>=MAX_PROJECTS){
        return res.status(403).json({message:`You can have up to ${MAX_PROJECTS} projects. Delete one first.`})
      }

      const project=await Project.create({
        owner:userId,
        name,
        description
      })

      return res.status(201).json(project)

    } catch (error) {
        return fail(res,"create project error",error)
    }
}

export const getProjects=async (req,res) => {
    try {
      const userId=req.headers["x-user-id"]
      if(!userId){
        return res.status(401).json({message:"userid is required"})
      }


      const projects=await Project.find({
        owner:userId
      }).sort({updatedAt:-1})

      return res.status(200).json(projects)
      

    } catch (error) {
        return fail(res,"get projects error",error)
    }
}


export const getProjectById=async (req,res) => {
    try {
      const {id}=req.params
      const userId=req.headers["x-user-id"]

      const project=await Project.findOneAndUpdate({_id:id,owner:userId},{lastOpenedAt:new Date()},{returnDocument:"after"})
      if(!project){
        return res.status(404).json({message:"project not found"})
      }
      return res.status(200).json(project)

    } catch (error) {
        return fail(res,"get project by id error",error)
    }
}


export const getStarredProjects=async (req,res) => {
    try {
      const userId=req.headers["x-user-id"]
      if(!userId){
        return res.status(401).json({message:"userid is required"})
      }

      const projects=await Project.find({
        owner:userId,
        starred:true
      }).sort({updatedAt:-1})

      return res.status(200).json(projects)

    } catch (error) {
        return fail(res,"get starred projects error",error)
    }
}


export const toggleStar=async (req,res) => {
   try {
     
      const {id}=req.params
       const userId=req.headers["x-user-id"]
      const project=await Project.findOne({_id:id,owner:userId})
      if(!project){
        return res.status(404).json({message:"project not found"})
      }
      project.starred=!project.starred
      await project.save()
      return res.status(200).json(project)

    } catch (error) {
        return fail(res,"toggle star error",error)
    }
}



export const deleteProject=async (req,res) => {
   try {
  
      const {id}=req.params
      const userId=req.headers["x-user-id"]
      const project=await Project.findOneAndDelete({_id:id,owner:userId})
      if(!project){
        return res.status(404).json({message:"project not found"})
      }

      // The project is gone either way; leftover files are only wasted space.
      await fetch(`${process.env.FILE_SERVICE_URL || "http://localhost:8003"}/project/${id}`,{
        method:"DELETE",
        headers:{"x-user-id":userId}
      }).catch((error)=>console.error("project files were not deleted:",error.message))
      await fetch(`${process.env.AI_SERVICE || "http://localhost:8004"}/project/${id}`,{
        method:"DELETE",
        headers:{"x-user-id":userId}
      }).catch((error)=>console.error("project chat was not deleted:",error.message))
      await Publication.deleteOne({projectId:id,owner:userId})

      return res.status(200).json(project)

    } catch (error) {
        return fail(res,"project delete error",error)
    }
}



