import crypto from "crypto"
import { AIMessage, HumanMessage, mapChatMessagesToStoredMessages, mapStoredMessagesToChatMessages } from "@langchain/core/messages"
import { graph } from "../graph/graph.js"
import { fail } from "../../../shared/http/errors.js"
import Run from "../models/run.model.js"
import { deductCredits, refundCredits } from "../utils/credits.js"

const COST = 10
const MAX_MESSAGE = 8000
const MAX_HISTORY = 6
const MAX_STEPS = 40
// Hosts such as AWS Amplify end a request after 60 seconds. A longer task is paused before
// that, and the app continues it with a new request.
const REQUEST_MS = (Number(process.env.AI_REQUEST_SECONDS) || 50) * 1000
const SMALLER_STEPS = "Your last reply took too long and was lost. Continue the task with one short file per reply."

const buildHistory = (history) => {
    if (!Array.isArray(history)) return []
    return history
        .filter((item) => typeof item?.content === "string" && item.content && (item.role === "user" || item.role === "assistant"))
        .slice(-MAX_HISTORY)
        .map(({ role, content }) => {
            const text = content.slice(0, MAX_MESSAGE)
            return role === "user" ? new HumanMessage(text) : new AIMessage(text)
        })
}

const textOf = (content) => {
    if (typeof content === "string") return content
    if (!Array.isArray(content)) return ""
    return content.filter((item) => item.type === "text").map((item) => item.text).join("")
}

const sendEvent = (res, type, data) => {
    if (res.writableEnded || res.destroyed) return
    res.write(`event:${type}\ndata:${JSON.stringify(data)}\n\n`)
}

// Checks a new message and takes the credits for it. Returns nothing if it already answered.
const startRun = async (req, res, userId) => {
    const { projectId, message, history } = req.body
    if (typeof message !== "string" || !message.trim()) {
        res.status(400).json({ message: "Write a message first." })
        return
    }
    if (message.length > MAX_MESSAGE) {
        res.status(400).json({ message: `Keep the message under ${MAX_MESSAGE} characters.` })
        return
    }

    try {
        await deductCredits({ userId, amount: COST })
    } catch (error) {
        const insufficient = error.response?.status === 402
        res.status(insufficient ? 402 : 502).json({
            message: insufficient ? "You don't have enough credits." : "Couldn't check your credits. Try again."
        })
        return
    }
    return {
        projectId, userId, steps: 0, stalled: 0,
        // True once the user received something for their credits.
        delivered: false,
        messages: [...buildHistory(history), new HumanMessage(message.trim())]
    }
}

// Continuing is free, so a paused task is removed as it is read and can't be continued twice.
const resumeRun = async (req, res, userId) => {
    const { projectId, runId } = req.body
    const run = typeof runId === "string" && await Run.findOneAndDelete({ _id: runId, userId, projectId }).lean()
    if (!run) {
        res.status(409).json({ message: "This task can't be continued. Send your message again." })
        return
    }
    return { ...run, messages: mapStoredMessagesToChatMessages(JSON.parse(run.messages)) }
}

const pauseRun = async ({ userId, projectId, messages, steps, stalled, delivered }) => {
    const runId = crypto.randomUUID()
    await Run.create({
        _id: runId, userId, projectId, steps, stalled, delivered,
        messages: JSON.stringify(mapChatMessagesToStoredMessages(messages))
    })
    return runId
}

export const chat = async (req, res) => {
    const { projectId, runId } = req.body
    const userId = req.headers["x-user-id"]

    if (typeof projectId !== "string" || !projectId) {
        return res.status(400).json({ message: "projectId is required" })
    }

    const deadline = Date.now() + REQUEST_MS
    let run
    try {
        run = await (runId === undefined ? startRun : resumeRun)(req, res, userId)
    } catch (error) {
        return fail(res, "ai chat could not start", error)
    }
    if (!run) return

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    res.setHeader("X-Accel-Buffering", "no")
    res.flushHeaders()

    // Stops the model when the user closes the page, so no more tokens are paid for.
    const closed = new AbortController()
    res.once("close", () => closed.abort())

    // Only the model may be interrupted. A file change always finishes and is recorded first.
    const pause = new AbortController()
    let thinking = true
    let timeUp = false
    const timer = setTimeout(() => {
        timeUp = true
        if (thinking) pause.abort()
    }, deadline - Date.now())

    const stepsBefore = run.steps
    let toolCalls = []
    let finalMessage = ""

    try {
        sendEvent(res, "start", { success: true })

        const stream = await graph({ projectId, userId }).stream(
            { messages: [...run.messages] },
            { streamMode: "updates", recursionLimit: MAX_STEPS - run.steps, signal: AbortSignal.any([closed.signal, pause.signal]) }
        )

        for await (const chunk of stream) {
            run.steps++
            const last = chunk.agent?.messages?.at(-1)
            if (last) thinking = false
            if (last?.tool_calls?.length) {
                toolCalls = chunk.agent.messages
                last.tool_calls.forEach((call) => sendEvent(res, "tool_start", { tool: call.name }))
            } else if (last) {
                const content = textOf(last.content)
                if (content) {
                    finalMessage = content
                    run.delivered = true
                    sendEvent(res, "message", { content })
                }
            }

            for (const toolMessage of chunk.tools?.messages || []) {
                let result
                try {
                    result = JSON.parse(toolMessage.content)
                } catch {
                    continue
                }
                if (result?.operation) {
                    run.delivered = true
                    sendEvent(res, result.operation, result)
                }
            }

            if (chunk.tools) {
                run.messages.push(...toolCalls, ...chunk.tools.messages)
                thinking = true
                if (timeUp) pause.abort()
            }
        }
        sendEvent(res, "done", { success: true, message: finalMessage || "done" })
    } catch (caught) {
        if (closed.signal.aborted) return
        let error = caught
        if (pause.signal.aborted && run.steps < MAX_STEPS) {
            // One reply that doesn't fit in a whole request gets a second try with a hint.
            run.stalled = run.steps > stepsBefore ? 0 : run.stalled + 1
            if (run.stalled) run.messages.push(new HumanMessage(SMALLER_STEPS))
            if (run.stalled < 2) {
                try {
                    sendEvent(res, "continue", { runId: await pauseRun(run) })
                    return res.end()
                } catch (failure) {
                    error = failure
                }
            }
        }
        console.error("ai chat failed:", error.message)
        if (!run.delivered) await refundCredits({ userId, amount: COST })
        sendEvent(res, "error", {
            message: run.delivered
                ? "The AI stopped before finishing. The changes so far are saved."
                : "The AI couldn't answer, so your credits were returned. Try again."
        })
    } finally {
        clearTimeout(timer)
    }
    res.end()
}
