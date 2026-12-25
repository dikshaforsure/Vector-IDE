import { api } from "../utils/axios"

// Failed requests show a message by themselves (utils/axios.js), so callers only need the data.
const request = async (method, url, data) => {
    try {
        return (await api.request({ method, url, data })).data
    } catch (error) {
        console.log(error)
        return null
    }
}

export const getChat = (projectId) => request("get", `/api/ai/chat/${projectId}`)
export const refreshDocument = (projectId) => request("put", `/api/ai/document/${projectId}`)

export const getChanges = (projectId) => request("get", `/api/file/changes/${projectId}`)
export const undoChanges = (projectId, batch) => request("post", `/api/file/undo/${projectId}`, { batch })

export const getViva = (projectId) => request("get", `/api/ai/viva/${projectId}`)
export const startViva = (projectId) => request("post", "/api/ai/viva", { projectId })
export const answerViva = (projectId, vivaId, index, answer) => request("post", "/api/ai/viva/answer", { projectId, vivaId, index, answer })

export const getPublication = (projectId) => request("get", `/api/project/${projectId}/publication`)
export const publish = (projectId, settings) => request("put", `/api/project/${projectId}/publication`, settings)
export const unpublish = (projectId) => request("delete", `/api/project/${projectId}/publication`)

export const getShared = async (slug) => {
    try {
        return (await api.get(`/api/public/${encodeURIComponent(slug)}`, { quiet: true })).data
    } catch (error) {
        return { missing: error.response?.status === 404, failed: true }
    }
}
export const reportShared = (slug) => request("post", `/api/public/${encodeURIComponent(slug)}/report`)
