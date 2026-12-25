// Runs the gateway and its services (without the terminal) in one process, as one server.
// Used on AWS Amplify and in the Docker image. Only the gateway accepts outside traffic. Run build.js first.
import { flushCompileCache } from "module"
import path from "path"
import { fileURLToPath } from "url"

const root = path.dirname(fileURLToPath(import.meta.url))
const env = process.env
// Used while building the image, to save Node's compiled code for faster starts.
const warmup = process.argv.includes("--warmup")

const required = ["MONGODB_URI", "OPENROUTER_API_KEY"]
const missing = required.filter((name) => !env[name])
if (missing.length) {
    console.error(`Missing environment variables: ${missing.join(", ")}`)
    process.exit(1)
}

// Every service has its own database on the same cluster.
const database = (name) => {
    const url = new URL(env.MONGODB_URI)
    url.pathname = `/${name}`
    return url.toString()
}
const pick = (...names) => Object.fromEntries(names.filter((name) => env[name]).map((name) => [name, env[name]]))
const local = (port) => `http://127.0.0.1:${port}`
// Where Stripe sends customers back to.
const appUrl = env.APP_URL || `http://localhost:${env.PORT || 10000}`
const internal = (port, settings) => ({ HOST: "127.0.0.1", PORT: String(port), ...settings })

// Read by the bundles, see build.js. Each service only gets the settings it needs.
globalThis.serviceEnv = {
    gateway: {
        PORT: env.PORT || "10000",
        AUTH_SERVICE: local(8001), PROJECT_SERVICE: local(8002), FILE_SERVICE: local(8003),
        AI_SERVICE: local(8004), PAYMENT_SERVICE: local(8006),
        FRONTEND_DIST: path.join(root, "../frontend/dist"), ...pick("HOST", "TRUST_PROXY_HOPS"),
    },
    auth: internal(8001, { MONGODB_URI: database("auth"), ...pick("FIREBASE_PROJECT_ID") }),
    project: internal(8002, { MONGODB_URI: database("project"), FILE_SERVICE_URL: local(8003), AI_SERVICE: local(8004) }),
    file: internal(8003, { MONGODB_URI: database("file") }),
    ai: internal(8004, { MONGODB_URI: database("ai"), AUTH_SERVICE: local(8001), PROJECT_SERVICE: local(8002), FILE_SERVICE_URL: local(8003), ...pick("OPENROUTER_API_KEY", "AI_MODEL", "AI_MAX_TOKENS", "AI_BASE_URL", "AI_REQUEST_SECONDS") }),
    payment: internal(8006, { MONGODB_URI: database("payment"), AUTH_SERVICE: local(8001), APP_URL: appUrl, ...pick("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET") }),
}

process.on("SIGTERM", () => process.exit(0))
process.on("SIGINT", () => process.exit(0))

// Any failure here ends the process, so the host restarts it in a known-good state.
for (const name of Object.keys(globalThis.serviceEnv)) {
    await import(`./dist/${name}.mjs`)
}

if (warmup) {
    flushCompileCache()
    process.exit(0)
}
