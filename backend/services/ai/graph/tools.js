import { tool } from "@langchain/core/tools"
import z from "zod"
import { HIDDEN, hideSecrets, isSecretFile } from "../../../shared/security/secrets.js"

const DOCUMENT = "PROJECT.md"
const MAX_DELETES = 10
const MAX_READ = 60_000

const text = (max) => z.string().trim().min(1).max(max)
const reply = (data) => JSON.stringify({ success: true, ...data })

const compactTree = (items = []) => items.map(({ _id, name, type, children }) =>
    type === "folder" ? { _id, name, type, children: compactTree(children) } : { _id, name, type })

const PROTECTED = `${DOCUMENT} is written by the app. Use describe_project instead.`

// What the AI may do is decided here, in code. A prompt can be talked around; a missing tool can't.
export const buildTools = ({ files, canWrite, savePlan, saveOverview }) => {
    let deletes = 0
    let previous = Promise.resolve()

    // LangGraph starts all tools of a reply at once. They wait for each other here, because two
    // edits of the same file at the same time would lose one of them.
    // Failures go back to the AI as a result it can react to.
    const make = (name, description, schema, run) => tool((input) => {
        previous = previous.then(() => run(input)).catch((error) => JSON.stringify({ success: false, error: error.message }))
        return previous
    }, { name, description, schema })

    const readable = async (id) => {
        const file = await files.get(id)
        if (file.type !== "file") throw new Error("That is a folder, not a file.")
        if (isSecretFile(file.name)) throw new Error("This file holds secrets, so it can't be opened by the AI.")
        return file
    }
    const writable = async (id) => {
        const file = await readable(id)
        if (file.name === DOCUMENT) throw new Error(PROTECTED)
        return file
    }
    const newName = (name) => {
        if (name === DOCUMENT) throw new Error(PROTECTED)
        if (isSecretFile(name)) throw new Error("Don't create files for secrets. Browser code can't keep a secret.")
        return name
    }
    const noPlaceholder = (content) => {
        if (content.includes(HIDDEN)) throw new Error(`"${HIDDEN}" stands for a key the AI can't see. Use edit_file and leave that line out.`)
    }
    const summary = (operation, { _id, name, type }) => reply({ operation, [type]: { _id, name, type } })

    const read = [
        make("get_tree", "List the project's folders and files with their IDs.", z.object({}),
            async () => reply({ tree: compactTree(await files.tree()) })),
        make("get_file", "Read one file. Do this before changing a file you didn't just write.", z.object({ fileId: text(64) }),
            async ({ fileId }) => {
                const file = await readable(fileId)
                // Every character is paid for, and a huge file would push the task itself out of memory.
                if (file.content.length > MAX_READ) throw new Error("This file is too large for the AI to read.")
                return reply({ file: { _id: file._id, name: file.name, content: hideSecrets(file.content) } })
            }),
        make("propose_plan", "Show the student a plan and wait for their approval. Call it alone, once.", z.object({
            summary: text(400).describe("What will be built, in one or two plain sentences"),
            size: z.enum(["small", "medium", "large"]).describe("How much code the whole plan needs. small: a change or one simple page. medium: several features. large: many screens or features"),
            features: z.array(text(200)).min(1).max(8),
            steps: z.array(text(200)).min(1).max(6).describe("Build steps in order"),
            decisions: z.array(z.object({
                question: text(200),
                options: z.array(z.object({ name: text(80), why: text(200).describe("When this option is the better one") })).min(2).max(3),
                suggested: text(80).describe("The name of the option you would pick"),
            })).max(3).describe("Real choices the student should make themselves"),
        }), async (plan) => reply({ operation: "plan_proposed", planId: await savePlan(plan) })),
    ]
    if (!canWrite) return read

    return [
        ...read,
        make("create_folder", "Create a folder.", z.object({ name: text(100), parentId: text(64) }),
            async (input) => summary("folder_created", await files.createFolder(input))),
        make("create_file", "Create a new file with its complete content.", z.object({ name: text(100), parentId: text(64), content: z.string() }),
            async (input) => {
                newName(input.name)
                noPlaceholder(input.content)
                return summary("file_created", await files.createFile(input))
            }),
        make("edit_file", "Change part of a file. Prefer this for every change to an existing file.", z.object({
            fileId: text(64),
            find: z.string().min(1).describe("Exact text from the file that appears only once"),
            replace: z.string(),
        }), async ({ fileId, find, replace }) => {
            const file = await writable(fileId)
            const parts = file.content.split(find)
            if (parts.length === 1) throw new Error("That text isn't in the file. Read the file again and copy it exactly.")
            if (parts.length > 2) throw new Error("That text appears more than once. Include more lines around it.")
            noPlaceholder(replace)
            return summary("file_updated", await files.update({ id: fileId, content: parts.join(replace) }))
        }),
        make("rewrite_file", "Replace a whole file. Only when most of it changes.", z.object({ fileId: text(64), content: z.string() }),
            async ({ fileId, content }) => {
                await writable(fileId)
                noPlaceholder(content)
                return summary("file_updated", await files.update({ id: fileId, content }))
            }),
        make("delete_file", "Delete one file that is no longer needed.", z.object({ fileId: text(64) }),
            async ({ fileId }) => {
                await writable(fileId)
                if (++deletes > MAX_DELETES) throw new Error("Too many files deleted in one task. Ask the student first.")
                return summary("file_deleted", await files.remove(fileId))
            }),
        make("finish_step", "Tell the student that one step of the plan is done.", z.object({
            step: text(200),
            explanation: text(600).describe("What changed and why, in simple words a beginner understands"),
        }), async (input) => reply({ operation: "step_done", ...input })),
        make("describe_project", "Save the project's description. Call it once at the end of every task that changed files.", z.object({
            purpose: text(500).describe("What the project does and for whom"),
            howItWorks: z.array(text(400)).min(1).max(8).describe("How data and control flow through the code, in order"),
            files: z.array(z.object({ name: text(200), purpose: text(300) })).min(1).max(15).describe("The main files"),
            limits: z.array(text(300)).max(5).describe("What it can't do yet"),
            tasks: z.array(text(300)).max(3).describe("Small changes the student could make alone to learn the code"),
        }), async (overview) => {
            await saveOverview(overview)
            return reply({ operation: "project_described" })
        }),
    ]
}
