import { ChatOpenRouter } from "@langchain/openrouter";

const llm = new ChatOpenRouter({
  model: process.env.AI_MODEL || "deepseek/deepseek-chat",
  temperature: 0,
  // A whole file is written in one reply, so a low limit cuts files off halfway.
  maxTokens: Number(process.env.AI_MAX_TOKENS) || 4096,
});

export default llm
