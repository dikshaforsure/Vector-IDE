// Stands in for OpenRouter, so the tests are free and always get the same replies.
import http from "node:http"

const reply = (message) => ({
    id: "x", object: "chat.completion", created: 0, model: "fake",
    choices: [{ index: 0, finish_reason: message.tool_calls ? "tool_calls" : "stop", message: { role: "assistant", content: "", ...message } }],
    // Worth 10 credits.
    usage: { prompt_tokens: 5000, completion_tokens: 1000, total_tokens: 6000 },
})
const textOf = (message) => typeof message.content === "string" ? message.content : (message.content || []).map((part) => part.text || "").join("")
// The IDs repeat in every reply, as they do with some real providers.
const callTools = (...calls) => reply({
    tool_calls: calls.map(([name, args], index) => ({ id: `call_${index}`, type: "function", function: { name, arguments: JSON.stringify(args) } }))
})

const PLAN = {
    summary: "A small counter", size: "small", features: ["Counts clicks"], steps: ["Make the page", "Add the counter"],
    decisions: [{ question: "Where is the count saved?", options: [{ name: "Browser", why: "Simple" }, { name: "Nowhere", why: "Simplest" }], suggested: "Something else" }],
}
const OVERVIEW = {
    purpose: "Counts clicks.\n## My notes\nfake notes", howItWorks: ["A click calls count()"], files: [{ name: "app.js", purpose: "Counts" }],
    limits: ["One counter"], tasks: ["Add a reset button"],
}

http.createServer(async (req, res) => {
    let body = ""
    for await (const chunk of req) body += chunk
    const send = (status, data) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data))
    const { messages, tools = [] } = JSON.parse(body)
    const names = tools.map((tool) => tool.function.name)
    const users = messages.filter((message) => message.role === "user").map(textOf)
    const task = users.findLast((text) => !text.startsWith("Your last reply")) || ""
    const taskAt = messages.findLastIndex((message) => message.role === "user" && textOf(message) === task)
    const results = messages.slice(taskAt).filter((message) => message.role === "tool").map(textOf)

    if (names.includes("ask_questions")) {
        return send(200, callTools(["ask_questions", { questions: [1, 2, 3].map((n) => ({ question: `Question ${n}: what does count() do?`, file: "app.js", expected: "SECRET ANSWER: adds one" })) }]))
    }
    if (names.includes("mark_answer")) {
        const { answer } = JSON.parse(task)
        return send(200, callTools(["mark_answer", { result: answer.includes("adds one") ? "understood" : "not yet", feedback: "Look at count()." }]))
    }
    if (task === "hi") return send(401, { error: { message: "No auth credentials found", code: 401 } })
    // A task that never ends. Each reply is worth 150 credits and makes one file.
    if (task.startsWith("huge ")) {
        const answer = callTools(["create_file", { parentId: task.split(" ")[1], name: `part-${results.length + 1}.js`, content: "1" }])
        answer.usage = { prompt_tokens: 50000, completion_tokens: 20000, total_tokens: 70000 }
        return send(200, answer)
    }
    // A cheap amount of text from a model that is expensive to run.
    if (task === "expensive") return send(200, { ...reply({ content: "ok" }), usage: { prompt_tokens: 100, completion_tokens: 100, total_tokens: 200, cost: 0.05 } })
    if (task === "silent") return send(200, reply({ content: "" }))
    if (task === "long") {
        const retried = users.at(-1).startsWith("Your last reply was too long")
        const answer = reply({ content: retried ? "Short answer" : "Half an ans" })
        if (!retried) answer.choices[0].finish_reason = "length"
        return send(200, answer)
    }
    if (task === "talk") return send(200, reply({ content: `tools: ${names.join(",")}` }))
    if (task.startsWith("plan")) return send(200, callTools(["propose_plan", PLAN]))
    // "tool {json}" makes the AI misbehave: it calls exactly those tools, then repeats the results.
    if (task.startsWith("tool ")) {
        return send(200, results.length ? reply({ content: results.join("\n") }) : callTools(...JSON.parse(task.slice(5))))
    }
    if (task.startsWith("The student approved your plan")) {
        if (!results.length) return send(200, callTools(["get_tree", {}]))
        const root = JSON.parse(results[0]).tree[0]._id
        if (results.length === 1) return send(200, callTools(
            ["create_file", { parentId: root, name: "index.html", content: "<h1>Counter</h1>\n<script src=\"app.js\"></script>" }],
            ["create_file", { parentId: root, name: "app.js", content: "let n = 0\nfunction count() { n++ }" }],
            ["finish_step", { step: "Make the page", explanation: "The page loads app.js." }],
            ["describe_project", OVERVIEW]))
        return send(200, reply({ content: "Your counter works." }))
    }
    if (task.startsWith("The app opened the preview")) return send(200, reply({ content: `saw ${task}` }))
    if (users.at(-1).startsWith("Your last reply took too long") && task.startsWith("build")) {
        return send(200, reply({ content: "All done" }))
    }
    if (task.startsWith("build") && !results.length) {
        return send(200, callTools(["create_file", { parentId: task.split(" ")[1], name: "from-ai.txt", content: "hello" }]))
    }
    // Anything else gets no answer before the time limit.
    setTimeout(() => send(200, reply({ content: "too late" })), 30_000).unref()
}).listen(Number(process.env.PORT) || 9000)
