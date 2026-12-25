import { SystemMessage, isAIMessage, isToolMessage } from "@langchain/core/messages"
import { MessagesAnnotation, StateGraph } from "@langchain/langgraph"
import { ToolNode } from "@langchain/langgraph/prebuilt"
import llm from "../utils/llm.js"
import { BUILD_PROMPT, PLAN_PROMPT } from "./prompt.js"

const MAX_MESSAGES = 30

// Long tasks drop their oldest steps, but never the request itself (at taskIndex).
export const recentMessages = (messages, taskIndex) => {
    const steps = messages.slice(taskIndex + 1)
    if (steps.length <= MAX_MESSAGES) return messages
    const recent = steps.slice(-MAX_MESSAGES)
    // A tool's result is not valid without the call that asked for it.
    while (recent.length && isToolMessage(recent[0])) recent.shift()
    return [messages[taskIndex], ...recent]
}

export const isPlan = (message) => typeof message?.content === "string" && message.content.startsWith('{"success":true,"operation":"plan_proposed"')

export const graph = ({ tools, canWrite, taskIndex }) => {
    const model = llm.bindTools(tools)
    const prompt = new SystemMessage(canWrite ? BUILD_PROMPT : PLAN_PROMPT)

    const agent = async (state, config) => {
        const reply = await model.invoke([prompt, ...recentMessages(state.messages, taskIndex)], { signal: config.signal })
        // LangGraph replaces messages and skips tool calls whose IDs it has seen, so an AI provider
        // that repeats its IDs would make the task stop halfway.
        reply.id = crypto.randomUUID()
        reply.tool_calls?.forEach((call) => { call.id = `call_${crypto.randomUUID().replaceAll("-", "")}` })
        return { messages: [reply] }
    }

    const afterAgent = (state) => {
        const last = state.messages.at(-1)
        return isAIMessage(last) && last.tool_calls?.length ? "tools" : "__end__"
    }
    // A proposed plan ends the task: only the student can continue it.
    const afterTools = (state) => {
        const lastCall = state.messages.findLastIndex((message) => isAIMessage(message))
        return state.messages.slice(lastCall + 1).some(isPlan) ? "__end__" : "agent"
    }

    return new StateGraph(MessagesAnnotation)
        .addNode("agent", agent)
        .addNode("tools", new ToolNode(tools))
        .addEdge("__start__", "agent")
        .addConditionalEdges("agent", afterAgent)
        .addConditionalEdges("tools", afterTools)
        .compile()
}
