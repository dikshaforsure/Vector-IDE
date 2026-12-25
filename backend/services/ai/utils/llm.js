import { ChatOpenRouter } from "@langchain/openrouter";

const llm = new ChatOpenRouter({
  model: process.env.AI_MODEL || "deepseek/deepseek-v4.1-flash",
  // Only changed by the tests, which use a stand-in for OpenRouter.
  baseURL: process.env.AI_BASE_URL || undefined,
  temperature: 0,
  // A whole file is written in one reply, so a low limit cuts files off halfway.
  maxTokens: Number(process.env.AI_MAX_TOKENS) || 8192,
});

export default llm
