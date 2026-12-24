import { AIMessage, HumanMessage } from "@langchain/core/messages"
import { graph } from "../graph/graph.js"
import { deductCredits, refundCredits } from "../utils/credits.js"

const COST = 10
const MAX_MESSAGE = 8000
const MAX_HISTORY = 6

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

export const chat = async (req, res) => {
    const { projectId, message, history } = req.body
    const userId = req.headers["x-user-id"]

    if (typeof projectId !== "string" || !projectId) {
        return res.status(400).json({ message: "projectId is required" })
    }
    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ message: "Write a message first." })
    }
    if (message.length > MAX_MESSAGE) {
        return res.status(400).json({ message: `Keep the message under ${MAX_MESSAGE} characters.` })
    }

    try {
        await deductCredits({ userId, amount: COST })
    } catch (error) {
        const insufficient = error.response?.status === 402
        return res.status(insufficient ? 402 : 502).json({
            message: insufficient ? "You don't have enough credits." : "Couldn't check your credits. Try again."
        })
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    res.setHeader("X-Accel-Buffering", "no")
    res.flushHeaders()

    // Stops the model when the user closes the page, so no more tokens are paid for.
    const abort = new AbortController()
    res.once("close", () => abort.abort())

    // True once the user received something for their credits.
    let delivered = false
    let finalMessage = ""

    try {
        sendEvent(res, "start", { success: true })

        const messages = [...buildHistory(history), new HumanMessage(message.trim())]
        const stream = await graph({ projectId, userId }).stream(
            { messages },
            { streamMode: "updates", recursionLimit: 40, signal: abort.signal }
        )

        for await (const chunk of stream) {
            const last = chunk.agent?.messages?.at(-1)
            if (last?.tool_calls?.length) {
                last.tool_calls.forEach((call) => sendEvent(res, "tool_start", { tool: call.name }))
            } else if (last) {
                const content = textOf(last.content)
                if (content) {
                    finalMessage = content
                    delivered = true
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
                    delivered = true
                    sendEvent(res, result.operation, result)
                }
            }
        }
        sendEvent(res, "done", { success: true, message: finalMessage || "done" })
    } catch (error) {
        if (abort.signal.aborted) return
        console.error("ai chat failed:", error.message)
        if (!delivered) await refundCredits({ userId, amount: COST })
        sendEvent(res, "error", {
            message: delivered
                ? "The AI stopped before finishing. The changes so far are saved."
                : "The AI couldn't answer, so your credits were returned. Try again."
        })
    }
    res.end()
}
