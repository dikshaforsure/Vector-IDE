import "dotenv/config"
import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import morgan from "morgan"
import proxy from "express-http-proxy"
import http from "http"
import httpProxy from "http-proxy"
import path from "path"
import { protect } from "./middleware/protect.js"
import { getCurrentUser } from "./controllers/user.controller.js"
import { proxyWithHeader } from "./utils/proxyWithHeader.js"
import { aiLimit, apiLimit, loginLimit, publicLimit } from "./middleware/limits.js"
import { securityHeaders } from "./middleware/securityHeaders.js"
import { errorHandler } from "../shared/http/errors.js"

const port = process.env.PORT || 8000
const services = {
    auth: process.env.AUTH_SERVICE || "http://localhost:8001",
    project: process.env.PROJECT_SERVICE || "http://localhost:8002",
    file: process.env.FILE_SERVICE || "http://localhost:8003",
    ai: process.env.AI_SERVICE || "http://localhost:8004",
    payment: process.env.PAYMENT_SERVICE || "http://localhost:8006",
}
// The terminal gives shell access to its host, so it is only reachable when explicitly configured.
const terminalService = process.env.TERMINAL_SERVICE

const app = express()
app.disable("x-powered-by")
// How many proxies the host puts in front, so that req.ip is the visitor and can't be faked.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS) || 0)
app.use(securityHeaders)
app.use(cors({
    origin: process.env.FRONTEND_URL || false,
    credentials: true
}))

let ready = false
app.get("/healthz", async (req, res) => {
    if (!ready) {
        // Any normal reply, even 401, means the service is up.
        const checks = await Promise.all(Object.values(services).map((url) =>
            fetch(url, { signal: AbortSignal.timeout(3000) }).then((r) => r.status < 500, () => false)
        ))
        ready = checks.every(Boolean)
    }
    return res.status(ready ? 200 : 503).json({ ready })
})

app.use(cookieParser())
app.use(morgan("dev"))
app.use((req, res, next) => {
    // Services trust these headers, so outside requests may not set them.
    for (const name of ["x-user-id", "x-actor", "x-batch", "x-visitor"]) delete req.headers[name]
    next()
})

// Only login and logout are public. The auth service's credit routes are internal.
app.post("/api/auth/login", loginLimit, proxy(services.auth, { proxyReqPathResolver: () => "/login" }))
app.post("/api/auth/logout", proxy(services.auth, { proxyReqPathResolver: () => "/logout" }))
app.use("/api/project", protect, apiLimit, proxyWithHeader(services.project))
app.use("/api/file", protect, apiLimit, proxyWithHeader(services.file))
// Every POST can start paid AI work. The other requests only read or save.
app.use("/api/ai", protect, (req, res, next) => (req.method === "POST" ? aiLimit : apiLimit)(req, res, next), proxyWithHeader(services.ai))
// Shared projects, which anyone with the link can open.
app.use("/api/public", publicLimit, proxy(services.project, {
    proxyReqPathResolver: (req) => `/public${req.url}`,
    proxyReqOptDecorator: (options, req) => {
        options.headers["x-visitor"] = req.ip
        return options
    }
}))
// Stripe has no login session; the payment service checks its signature instead.
app.post("/api/payment/webhook", proxy(services.payment, { proxyReqPathResolver: () => "/webhook" }))
app.use("/api/payment", protect, apiLimit, proxyWithHeader(services.payment))
app.get("/api/me", protect, getCurrentUser)
app.use("/api", (req, res) => res.status(404).json({ message: "not found" }))

const server = http.createServer(app)

if (terminalService) {
    const socketProxy = httpProxy.createProxyServer({ target: terminalService, ws: true })
    socketProxy.on("error", (error, req, res) => {
        console.log("terminal proxy error", error.message)
        if (res?.writeHead && !res.headersSent) res.writeHead(502)
        res?.end?.()
    })
    app.use((req, res, next) => req.path.startsWith("/socket.io") ? socketProxy.web(req, res) : next())
    server.on("upgrade", (req, socket, head) => {
        if (req.url.startsWith("/socket.io")) socketProxy.ws(req, socket, head)
        else socket.destroy()
    })
}

if (process.env.FRONTEND_DIST) {
    const dist = path.resolve(process.env.FRONTEND_DIST)
    app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }))
    app.use(express.static(dist))
    // Client-side routes such as /project/:id
    app.use((req, res, next) => {
        if (req.method !== "GET" || !req.accepts("html")) return next()
        res.sendFile("index.html", { root: dist })
    })
} else {
    app.get("/", (req, res) => {
        res.json({ "message": "hello from gateway" })
    })
}

app.use(errorHandler)

server.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.log(`gateway started at ${port}`)
})
