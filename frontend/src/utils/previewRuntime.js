// Runs inside the preview iframe. It is inserted as text, so it can't import anything.
window.preview = (() => {
    // Read by checkPreview.js and SharedProject.jsx. This frame has no origin of its own to name.
    const tell = (data) => window.parent.postMessage({ from: "vector-preview", ...data }, "*")

    const showError = (message) => {
        tell({ error: String(message) })
        let box = document.getElementById("__preview_error")
        if (!box) {
            box = document.createElement("pre")
            box.id = "__preview_error"
            box.style.cssText = "position:fixed;inset:auto 0 0 0;z-index:2147483647;margin:0;padding:14px 16px;max-height:50vh;overflow:auto;background:#450a0a;color:#fecaca;font:13px/1.5 monospace;white-space:pre-wrap"
            document.documentElement.appendChild(box)
        }
        box.textContent = message
    }

    // The sandbox has no storage of its own, so give projects one that lasts until the next reload.
    // On a shared page, the page around this frame keeps localStorage for the next visit.
    for (const name of ["localStorage", "sessionStorage"]) {
        const data = new Map(name === "localStorage" ? Object.entries(window.previewStorage || {}) : [])
        const save = () => name === "localStorage" && tell({ storage: Object.fromEntries(data) })
        Object.defineProperty(window, name, {
            value: {
                getItem: (key) => data.has(String(key)) ? data.get(String(key)) : null,
                setItem: (key, value) => { data.set(String(key), String(value)); save() },
                removeItem: (key) => { data.delete(String(key)); save() },
                clear: () => { data.clear(); save() },
                key: (index) => [...data.keys()][index] ?? null,
                get length() { return data.size },
            },
        })
    }
    window.addEventListener("error", (event) => event.message && showError(event.message))
    window.addEventListener("unhandledrejection", (event) => showError(String(event.reason?.message || event.reason)))

    const runModules = async ({ modules, packages, entry }) => {
        const loaded = {}
        await Promise.all(Object.entries(packages).map(async ([name, url]) => {
            try {
                const namespace = await import(url)
                loaded[name] = { ...namespace, __esModule: true, default: namespace.default ?? namespace }
            } catch {
                throw new Error(`Couldn't load the package "${name}". Check its name and version in package.json.`)
            }
            // The iframe has no real address, so routers have to keep the current page in memory.
            if (name === "react-router-dom" || name === "react-router") {
                loaded[name].BrowserRouter = loaded[name].MemoryRouter
                loaded[name].createBrowserRouter = loaded[name].createMemoryRouter
            }
        }))

        const cache = {}
        const load = (path) => {
            if (cache[path]) return cache[path].exports
            const module = cache[path] = { exports: {} }
            const { code, imports } = modules[path]
            const require = (name) => {
                const target = imports[name]
                if (target.module) return load(target.module)
                if (target.package) return loaded[target.package]
                return { __esModule: true, default: target.value }
            }
            new Function("module", "exports", "require", "process", `${code}\n//# sourceURL=${path}`)(
                module, module.exports, require, { env: { NODE_ENV: "development" } })
            return module.exports
        }
        load(entry)
    }

    let running = Promise.resolve()
    window.addEventListener("load", async () => {
        await running
        await new Promise((resolve) => setTimeout(resolve, 1500))
        const visible = document.body.innerText.trim() || document.querySelector("canvas, img, svg, video, input, button")
        tell({ ready: true, blank: !visible })
    })

    return { run: (project) => { running = runModules(project).catch((error) => showError(error.message)) } }
})()
