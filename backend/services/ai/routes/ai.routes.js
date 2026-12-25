import express from "express"
import { chat, deleteProjectData, getChat, updateProjectDocument } from "../controllers/ai.controller.js"
import { answerViva, getViva, startViva } from "../controllers/viva.controller.js"
import { requireProject } from "../utils/project.js"

const router=express.Router()

// The gateway limits POST requests more strictly, because each one can call the AI.
router.post("/chat",requireProject,chat)
router.get("/chat/:projectId",requireProject,getChat)
router.put("/document/:projectId",requireProject,updateProjectDocument)
router.get("/viva/:projectId",requireProject,getViva)
router.post("/viva/answer",requireProject,answerViva)
router.post("/viva",requireProject,startViva)
router.delete("/project/:projectId",deleteProjectData)

export default router
