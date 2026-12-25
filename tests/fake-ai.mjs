// Stands in for OpenRouter, so the tests are free and always get the same replies.
import http from "node:http"

const reply = (message) => ({
    id: "x", object: "chat.completion", created: 0, model: "fake",
    choices: [{ index: 0, finish_reason: message.tool_calls ? "tool_calls" : "stop", message: { role: "assistant", content: "", ...message } }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
})
const textOf = (message) => typeof message.content === "string" ? message.content : (message.content || []).map((part) => part.text || "").join("")

http.createServer(async (req, res) => {
    let body = ""
    for await (const chunk of req) body += chunk
    const { messages } = JSON.parse(body)
    const send = (status, data) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data))
    const [first, ...others] = messages.filter((message) => message.role === "user").map(textOf)

    if (first === "hi") return send(401, { error: { message: "No auth credentials found", code: 401 } })
    if (others.some((text) => text.startsWith("Your last reply took too long")) && first.startsWith("build")) {
        return send(200, reply({ content: "All done" }))
    }
    if (first.startsWith("build") && !messages.some((message) => message.role === "tool")) {
        const args = { parentId: first.split(" ")[1], name: "from-ai.txt", content: "hello" }
        return send(200, reply({ tool_calls: [{ id: "call_1", type: "function", function: { name: "create_file", arguments: JSON.stringify(args) } }] }))
    }
    // Anything else gets no answer before the time limit.
    setTimeout(() => send(200, reply({ content: "too late" })), 30_000).unref()
}).listen(Number(process.env.PORT) || 9000)
