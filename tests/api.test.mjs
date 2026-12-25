// End-to-end API tests. Start the stack first: see "Testing" in README.md.
import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import path from "node:path"
import { execFileSync } from "node:child_process"

const URL = "http://127.0.0.1:18080"
const compose = path.join(import.meta.dirname, "docker-compose.yml")
const exec = (...args) => execFileSync("docker", ["compose", "-f", compose, "exec", "-T", ...args]).toString().trim()
const mongo = (db, script) => exec("mongo", "mongosh", "--quiet", db, "--eval", script)
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex")

// Logging in needs Google, so the tests create two users and their sessions directly.
const id = () => crypto.randomBytes(12).toString("hex")
const alice = { _id: id(), name: "Alice", session: crypto.randomUUID() }
const bob = { _id: id(), name: "Bob", session: crypto.randomUUID() }
const alicePhone = crypto.randomUUID()

const call = async (user, method, url, body, headers = {}) => {
    const response = await fetch(URL + url, {
        method,
        headers: {
            ...(user && { cookie: `session=${user.session}` }),
            ...(body && { "content-type": "application/json" }),
            ...headers,
        },
        body: body && JSON.stringify(body),
    })
    const text = await response.text()
    let data = text
    try { data = JSON.parse(text) } catch { /* HTML or an event stream */ }
    return { status: response.status, data, headers: response.headers }
}
const credits = async (user) => (await call(user, "GET", "/api/me")).data.credits

before(() => {
    for (const user of [alice, bob]) {
        const email = `${user._id}@example.test`
        mongo("auth", `db.users.insertOne({_id:ObjectId("${user._id}"),firebaseUid:"${user._id}",name:"${user.name}",email:"${email}",credits:15})`)
        for (const session of user === alice ? [user.session, alicePhone] : [user.session]) {
            mongo("auth", `db.sessions.insertOne({_id:"${hash(session)}",user:ObjectId("${user._id}"),expiresAt:new Date(Date.now()+600000)})`)
        }
    }
})

let project, root, file

test("serves the app, client-side routes and security headers", async () => {
    const page = await call(null, "GET", "/project/anything", null, { accept: "text/html" })
    assert.equal(page.status, 200)
    assert.match(page.data, /id="root"/)
    assert.match(page.headers.get("content-security-policy"), /frame-ancestors https:\/\/dikshaa\.me https:\/\/www\.dikshaa\.me;/)
    assert.equal(page.headers.get("x-content-type-options"), "nosniff")
    assert.equal(page.headers.get("x-powered-by"), null)
})

test("rejects requests without a login", async () => {
    for (const url of ["/api/me", "/api/project", "/api/file/tree/" + id()]) {
        assert.equal((await call(null, "GET", url)).status, 401, url)
    }
    assert.equal((await call(null, "POST", "/api/auth/login", { token: "bad" })).status, 401)
    assert.equal((await call(null, "POST", "/api/auth/login", { token: { $ne: null } })).status, 400)
})

test("does not expose internal routes or the terminal", async () => {
    for (const url of ["/api/auth/user/add-credits", "/api/auth/login/%2e%2e/user/add-credits", "/api/auth//user/add-credits"]) {
        assert.equal((await call(alice, "POST", url, { userId: alice._id, credits: 999 })).status, 404, url)
    }
    assert.doesNotMatch(String((await call(null, "GET", "/socket.io/?EIO=4&transport=polling")).data), /"sid"/)
})

test("creates a project and ignores a forged user header", async () => {
    assert.equal((await call(alice, "POST", "/api/project", { name: "  " })).status, 400)
    const created = await call(alice, "POST", "/api/project", { name: "Shop" }, { "x-user-id": bob._id })
    assert.equal(created.status, 201)
    assert.equal(created.data.owner, alice._id)
    project = created.data._id
    root = (await call(alice, "POST", "/api/file/create-root-folder", { projectId: project, projectName: "Shop" })).data._id
    assert.ok(root)
})

test("creates, saves and renames files", async () => {
    const add = (name, extra) => call(alice, "POST", "/api/file/create-file", { projectId: project, parentId: root, name, ...extra })
    file = (await add("index.html", { content: "<h1>Hi</h1>" })).data._id
    assert.ok(file)
    assert.equal((await add("index.html")).status, 400)
    for (const name of ["../secret", "a/b", "a\\b", "..", { $ne: 1 }]) assert.equal((await add(name)).status, 400, String(name))

    // Larger than Express's default limit of 100 KB.
    const saved = await call(alice, "POST", `/api/file/update/${file}`, { content: "x".repeat(300_000) })
    assert.equal(saved.data.size, 300_000)
    assert.equal((await call(alice, "POST", `/api/file/update/${file}`, { content: "x".repeat(1_100_000) })).status, 413)

    // Renaming alone must not touch the content.
    const renamed = await call(alice, "POST", `/api/file/update/${file}`, { name: "home.htm" })
    assert.equal(renamed.data.size, 300_000)
    assert.equal(renamed.data.extension, "htm")
    await add("other.js")
    assert.equal((await call(alice, "POST", `/api/file/update/${file}`, { name: "other.js" })).status, 409)
})

test("keeps users out of each other's data", async () => {
    const attempts = [
        ["GET", `/api/project/${project}`], ["PATCH", `/api/project/${project}`], ["DELETE", `/api/project/${project}`],
        ["DELETE", `/api/file/${file}`], ["GET", `/api/file/${file}`],
        ["POST", "/api/file/create-file", { projectId: project, parentId: root, name: "x" }],
    ]
    for (const [method, url, body] of attempts) {
        const { status } = await call(bob, method, url, body)
        assert.ok(status === 404 || status === 400, `${method} ${url} returned ${status}`)
    }
    assert.deepEqual((await call(bob, "GET", `/api/file/tree/${project}`)).data, [])
    // Knowing a project's ID must not let someone change what its owner sees.
    await call(bob, "POST", "/api/file/create-root-folder", { projectId: project, projectName: "Mine" })
    assert.equal((await call(alice, "GET", `/api/file/tree/${project}`)).data.length, 1)
    assert.equal((await call(alice, "GET", `/api/file/${file}`)).status, 200)
})

test("answers bad input with a clear 4xx and no internals", async () => {
    const bad = await call(alice, "GET", "/api/project/not-an-id")
    assert.equal(bad.status, 400)
    assert.doesNotMatch(JSON.stringify(bad.data), /Cast|ObjectId|mongo/i)
    const broken = await fetch(URL + "/api/project", { method: "POST", headers: { cookie: `session=${alice.session}`, "content-type": "application/json" }, body: "{oops" })
    assert.equal(broken.status, 400)
    assert.ok((await broken.json()).message)
})

test("deleting a folder deletes everything inside it", async () => {
    const folder = async (name, parentId) => (await call(alice, "POST", "/api/file/create-folder", { projectId: project, parentId, name })).data._id
    const outer = await folder("src", root)
    const inner = await folder("parts", outer)
    const deep = (await call(alice, "POST", "/api/file/create-file", { projectId: project, parentId: inner, name: "a.js" })).data._id
    assert.equal((await call(alice, "DELETE", `/api/file/${outer}`)).status, 200)
    assert.equal((await call(alice, "GET", `/api/file/${deep}`)).status, 400)
    assert.equal((await call(alice, "DELETE", `/api/file/${root}`)).status, 400)
})

test("the file tree lists folders first", async () => {
    await call(alice, "POST", "/api/file/create-folder", { projectId: project, parentId: root, name: "zebra" })
    const [tree] = (await call(alice, "GET", `/api/file/tree/${project}`)).data
    assert.deepEqual(tree.children.map((node) => node.name), ["zebra", "home.htm", "other.js"])
})

test("returns the credits when the AI fails", async () => {
    // tests/fake-ai.mjs refuses this message.
    const reply = await call(alice, "POST", "/api/ai/chat", { projectId: project, message: "hi" })
    assert.equal(reply.status, 200)
    assert.match(reply.data, /event:start/)
    assert.match(reply.data, /credits were returned/)
    assert.equal(await credits(alice), 15)
    // A second request reuses the connection, which once failed with an empty 400.
    assert.equal((await call(alice, "POST", "/api/ai/chat", { projectId: project, message: "hi" })).status, 200)
    assert.equal((await call(alice, "POST", "/api/ai/chat", { projectId: project, message: " " })).status, 400)
})

// Follows a task through its pauses, like the app does.
const runTask = async (message) => {
    const rounds = []
    let body = { projectId: project, message }
    while (body) {
        const reply = await call(alice, "POST", "/api/ai/chat", body)
        assert.equal(reply.status, 200)
        rounds.push(reply.data)
        const runId = /event:continue\ndata:{"runId":"(.+?)"}/.exec(reply.data)?.[1]
        body = runId && { projectId: project, runId }
        if (runId && rounds.length === 1) {
            assert.equal((await call(bob, "POST", "/api/ai/chat", body)).status, 409)
        }
    }
    return rounds
}

test("continues a long AI task after the time limit and charges once", async () => {
    const rounds = await runTask(`build ${root}`)
    assert.equal(rounds.length, 3)
    assert.match(rounds[0], /event:file_created/)
    assert.doesNotMatch(rounds[1] + rounds[2], /event:file_created/)
    assert.match(rounds[2], /All done/)
    assert.match(rounds[2], /event:done/)
    assert.equal(await credits(alice), 5)
    // A finished or already continued task can't be used again for free answers.
    const used = /"runId":"(.+?)"/.exec(rounds[0])[1]
    assert.equal((await call(alice, "POST", "/api/ai/chat", { projectId: project, runId: used })).status, 409)
    assert.equal((await call(alice, "POST", "/api/ai/chat", { projectId: project, runId: { $ne: null } })).status, 409)
})

test("gives up on an AI that never answers and returns the credits", async () => {
    mongo("auth", `db.users.updateOne({_id:ObjectId("${alice._id}")},{$set:{credits:15}})`)
    const rounds = await runTask("stuck")
    assert.equal(rounds.length, 2)
    assert.match(rounds[1], /credits were returned/)
    assert.equal(await credits(alice), 15)
})

test("refuses the AI without enough credits", async () => {
    mongo("auth", `db.users.updateOne({_id:ObjectId("${bob._id}")},{$set:{credits:5}})`)
    assert.equal((await call(bob, "POST", "/api/ai/chat", { projectId: project, message: "hi" })).status, 402)
})

test("adds paid credits once, on every device, and only for signed events", async () => {
    const session = `cs_test_${id()}`
    mongo("payment", `db.payments.insertOne({userId:ObjectId("${alice._id}"),plan:"pro",amount:29900,credits:500,stripeSessionId:"${session}",status:"created"})`)
    const payload = JSON.stringify({ id: "evt", object: "event", type: "checkout.session.completed", data: { object: { id: session, payment_status: "paid", payment_intent: "pi" } } })
    const send = (secret) => {
        const time = Math.floor(Date.now() / 1000)
        const signature = crypto.createHmac("sha256", secret).update(`${time}.${payload}`).digest("hex")
        return fetch(URL + "/api/payment/webhook", { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${time},v1=${signature}` }, body: payload }).then((r) => r.status)
    }
    assert.equal(await send("whsec_wrong"), 400)
    assert.equal(await credits(alice), 15)
    assert.deepEqual(await Promise.all([send("whsec_test"), send("whsec_test")]), [200, 200])
    assert.equal(await credits(alice), 515)
    assert.equal(await credits({ session: alicePhone }), 515)
    assert.equal((await call(bob, "POST", "/api/payment/verify", { sessionId: session })).status, 404)
})

test("deleting a project deletes its files", async () => {
    assert.equal((await call(alice, "DELETE", `/api/project/${project}`)).status, 200)
    assert.equal(mongo("file", `db.files.countDocuments({projectId:ObjectId("${project}"),owner:ObjectId("${alice._id}")})`), "0")
})

test("refuses an expired session", async () => {
    const old = crypto.randomUUID()
    mongo("auth", `db.sessions.insertOne({_id:"${hash(old)}",user:ObjectId("${alice._id}"),expiresAt:new Date(Date.now()-1000)})`)
    assert.equal((await call({ session: old }, "GET", "/api/me")).status, 401)
    // The database holds only a hash, which is useless as a cookie.
    assert.equal((await call({ session: hash(alice.session) }, "GET", "/api/me")).status, 401)
})

test("logout ends only this session", async () => {
    assert.equal((await call(alice, "GET", "/api/auth/logout")).status, 404)
    assert.equal((await call(alice, "POST", "/api/auth/logout")).status, 200)
    assert.equal((await call(alice, "GET", "/api/me")).status, 401)
    assert.equal((await call({ session: alicePhone }, "GET", "/api/me")).status, 200)
})

test("limits how fast a user can call the AI", async () => {
    const statuses = []
    for (let i = 0; i < 12; i++) statuses.push((await call(bob, "POST", "/api/ai/chat", {})).status)
    assert.equal(statuses.at(-1), 429)
})

after(() => {
    mongo("auth", `db.users.deleteMany({_id:{$in:[ObjectId("${alice._id}"),ObjectId("${bob._id}")]}})`)
})
