import axios from "axios"

// Calls the file service for one user and one project. "actor" and "batch" are recorded in the
// project's history.
export const projectFiles=({projectId,userId,actor="ai",batch}) => {
    const http=axios.create({
        baseURL:process.env.FILE_SERVICE_URL,
        timeout:15000,
        headers:{"x-user-id":String(userId),"x-actor":actor,...(batch && {"x-batch":batch})}
    })
    const path=(value)=>encodeURIComponent(String(value))
    const send=async (request) => {
        try {
            return (await request).data
        } catch (error) {
            // The file service's messages are written for users, so the AI may read them too.
            throw new Error(error.response?.data?.message || "The file service didn't answer.",{cause:error})
        }
    }

    // A user can own several projects, but a task may only touch its own.
    const get=async (id) => {
        const file=await send(http.get(`/${path(id)}`))
        if(String(file.projectId)!==String(projectId)) throw new Error("file not found")
        return file
    }

    return {
        get,
        tree:()=>send(http.get(`/tree/${path(projectId)}`)),
        changes:()=>send(http.get(`/changes/${path(projectId)}`)),
        createFolder:({name,parentId})=>send(http.post("/create-folder",{projectId,name,parentId})),
        createFile:({name,parentId,content})=>send(http.post("/create-file",{projectId,name,parentId,content})),
        update:async ({id,content}) => {
            await get(id)
            return send(http.post(`/update/${path(id)}`,{content}))
        },
        remove:async (id) => {
            await get(id)
            return send(http.delete(`/${path(id)}`))
        }
    }
}

// Lists a tree's files with their paths, without the root folder's name.
export const listFiles=(tree=[])=>{
    const files=[]
    const walk=(nodes,parent)=>{
        for(const node of nodes || []){
            const path=parent?`${parent}/${node.name}`:node.name
            if(node.type==="file") files.push({...node,path})
            else walk(node.children,path)
        }
    }
    walk(tree[0]?.children,"")
    return files
}
