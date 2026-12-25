import express from "express"
import { createProject, deleteProject, getProjectById, getProjects, getStarredProjects, toggleStar } from "../controllers/project.controller.js"
import { getPublication, getShared, publish, reportShared, unpublish } from "../controllers/publication.controller.js"

const router=express.Router()

router.post("/",createProject)
router.get("/",getProjects)
router.get("/starred",getStarredProjects)
router.get("/public/:slug",getShared)
router.post("/public/:slug/report",reportShared)
router.get("/:id/publication",getPublication)
router.put("/:id/publication",publish)
router.delete("/:id/publication",unpublish)
router.get("/:id",getProjectById)
router.patch("/:id",toggleStar)
router.delete("/:id",deleteProject)

export default router