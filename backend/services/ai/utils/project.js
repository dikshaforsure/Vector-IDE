// The project service answers only for the project's owner.
export const requireProject = async (req, res, next) => {
    const projectId = req.params.projectId || req.body?.projectId
    if (typeof projectId !== "string" || !projectId) {
        return res.status(400).json({ message: "projectId is required" })
    }
    const url = `${process.env.PROJECT_SERVICE || "http://localhost:8002"}/${encodeURIComponent(projectId)}`
    const response = await fetch(url, { headers: { "x-user-id": req.headers["x-user-id"] }, signal: AbortSignal.timeout(10000) })
    if (!response.ok) {
        const missing = response.status === 404 || response.status === 400
        return res.status(missing ? 404 : 502).json({ message: missing ? "project not found" : "Something went wrong. Try again." })
    }
    req.scope = { projectId, userId: req.headers["x-user-id"] }
    next()
}
