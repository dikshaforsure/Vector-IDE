import crypto from "node:crypto"
import path from "node:path"
import { execFileSync } from "node:child_process"

export const URL = "http://127.0.0.1:18080"
const compose = path.join(import.meta.dirname, "docker-compose.yml")
const exec = (...args) => execFileSync("docker", ["compose", "-f", compose, "exec", "-T", ...args]).toString().trim()
export const mongo = (db, script) => exec("mongo", "mongosh", "--quiet", db, "--eval", script)
export const hash = (text) => crypto.createHash("sha256").update(text).digest("hex")
export const id = () => crypto.randomBytes(12).toString("hex")

// Logging in needs Google, so the tests create users and their sessions directly.
export const newUser = (name, credits = 15, sessions = [crypto.randomUUID()]) => {
    const user = { _id: id(), name, session: sessions[0] }
    const saved = sessions.map((session) => `db.sessions.insertOne({_id:"${hash(session)}",user:ObjectId("${user._id}"),expiresAt:new Date(Date.now()+600000)});`)
    mongo("auth", `db.users.insertOne({_id:ObjectId("${user._id}"),firebaseUid:"${user._id}",name:"${name}",email:"${user._id}@example.test",credits:${credits}});${saved.join("")}`)
    return user
}

export const call = async (user, method, url, body, headers = {}) => {
    const response = await fetch(URL + url, {
        method,
        headers: {
            ...(user && { cookie: `session=${user.session}` }),
            ...(body && { "content-type": "application/json" }),
            ...headers,
        },
        body: body && JSON.stringify(body),
    })
    const text = await response.text()
    let data = text
    try { data = JSON.parse(text) } catch { /* HTML or an event stream */ }
    return { status: response.status, data, headers: response.headers }
}
export const credits = async (user) => (await call(user, "GET", "/api/me")).data.credits

export const newProject = async (user, name = "Shop") => {
    const project = (await call(user, "POST", "/api/project", { name })).data._id
    const root = (await call(user, "POST", "/api/file/create-root-folder", { projectId: project, projectName: name })).data._id
    return { project, root }
}

// Lets the AI change files without going through the planning step.
export const allowWriting = (user, project) => mongo("ai", `db.plans.insertOne({projectId:"${project}",userId:"${user._id}",request:"r",summary:"s",features:[],steps:[],decisions:[],status:"approved",attempts:1,approvedAt:new Date()})`)
