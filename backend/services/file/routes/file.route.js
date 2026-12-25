import express from "express"
import { createFile, createFolder, createRootFolder, deleteFile, deleteProjectFiles, getChanges, getFile, getTree, undoChanges, updateFile } from "../controllers/file.controller.js"

const router=express.Router()

router.post("/create-root-folder",createRootFolder)
router.post("/create-folder",createFolder)
router.post("/create-file",createFile)
router.post("/update/:id",updateFile)
router.delete("/project/:projectId",deleteProjectFiles)
router.delete("/:id",deleteFile)
router.get("/:id",getFile)
router.get("/tree/:projectId",getTree)
router.get("/changes/:projectId",getChanges)
router.post("/undo/:projectId",undoChanges)

export default router