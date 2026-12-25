// Turns a project's files into one HTML document for the sandboxed preview iframe.
// JSX, TypeScript and imports are compiled here in the browser; npm packages come from esm.sh.

import runtime from './previewRuntime.js?raw'

const SCRIPT = /\.(jsx?|tsx?|mjs)$/
const CONFIG = /(^|\/)[^/]*\.config\.[cm]?[jt]s$/
const EXTENSIONS = ["", ".jsx", ".tsx", ".js", ".ts", ".mjs", ".json", "/index.jsx", "/index.tsx", "/index.js", "/index.ts"]
const REACT_FALLBACK = "18.3.1"

const isLocal = (url) => Boolean(url) && !/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)

// Paths are relative to the project's root folder, for example "src/App.jsx".
export const collectFiles = (tree) => {
    const files = new Map()
    const walk = (items, parent) => {
        for (const item of items || []) {
            const path = parent ? `${parent}/${item.name}` : item.name
            if (item.type === "file") files.set(path, item.content || "")
            else walk(item.children, path)
        }
    }
    const roots = tree || []
    walk(roots.length === 1 && roots[0].type === "folder" ? roots[0].children : roots, "")
    return files
}

const joinPath = (base, relative) => {
    const parts = relative.startsWith("/") ? [] : base.split("/").slice(0, -1)
    for (const part of relative.split(/[?#]/)[0].split("/")) {
        if (part === "..") parts.pop()
        else if (part && part !== ".") parts.push(part)
    }
    return parts.join("/")
}

const resolveImport = (files, from, name) => {
    const path = name.startsWith("@/") ? `src/${name.slice(2)}` : joinPath(from, name)
    const match = EXTENSIONS.map((extension) => path + extension).find((candidate) => files.has(candidate))
    if (match === undefined) throw new Error(`${from} imports "${name}", but that file doesn't exist.`)
    return match
}

const packageUrl = (name, versions) => {
    const [, pkg, subpath = ""] = /^((?:@[^/]+\/)?[^/]+)(\/.*)?$/.exec(name)
    const version = (key) => (versions[key] || "").replace(/^[\^~]/, "")
    const react = version("react") || REACT_FALLBACK
    const reactDom = version("react-dom") || react
    if (pkg === "react") return `https://esm.sh/react@${react}${subpath}`
    if (pkg === "react-dom") return `https://esm.sh/react-dom@${reactDom}${subpath}?deps=react@${react}`
    // Every package must share one copy of React, or hooks stop working.
    return `https://esm.sh/${pkg}${version(pkg) ? `@${version(pkg)}` : ""}${subpath}?deps=react@${react},react-dom@${reactDom}`
}

const compile = async (files, entry, versions) => {
    const { transform } = await import("sucrase")
    const modules = {}
    const packages = {}
    const styles = []
    const stylesheets = []

    const visit = (path) => {
        if (path in modules) return
        modules[path] = null
        const source = files.get(path)
        if (path.endsWith(".json")) {
            modules[path] = { code: `module.exports = ${source}`, imports: {} }
            return
        }
        let code
        try {
            code = transform(source, {
                transforms: [...(/\.tsx?$/.test(path) ? ["typescript"] : []), ...(path.endsWith(".ts") ? [] : ["jsx"]), "imports"],
                jsxRuntime: "automatic",
                production: true,
                filePath: path,
            }).code
        } catch (error) {
            throw new Error(error.message.replace(/^Error transforming /, ""), { cause: error })
        }
        code = code.replaceAll("import.meta.env", '({ MODE: "development", DEV: true, PROD: false, BASE_URL: "/" })')

        const imports = {}
        for (const [, name] of code.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)) {
            const local = /^(\.|\/|@\/)/.test(name)
            if (local && /\.(css|svg|png|jpe?g|gif|webp|ico)$/i.test(name)) {
                const file = resolveImport(files, path, name)
                if (file.endsWith(".css")) {
                    if (!styles.includes(file)) styles.push(file)
                    imports[name] = { value: {} }
                } else {
                    imports[name] = { value: `data:image/svg+xml,${encodeURIComponent(files.get(file))}` }
                }
            } else if (local) {
                imports[name] = { module: resolveImport(files, path, name) }
            } else if (name.endsWith(".css")) {
                stylesheets.push(packageUrl(name, versions).split("?")[0])
                imports[name] = { value: {} }
            } else {
                packages[name] = packageUrl(name, versions)
                imports[name] = { package: name }
            }
        }
        modules[path] = { code, imports }
        Object.values(imports).forEach((target) => target.module && visit(target.module))
    }
    visit(entry)
    return { modules, packages, styles, stylesheets }
}

// Stops file contents from closing the script tag they are placed in.
const inlineJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c")
const inlineScript = (code) => code.replace(/<\/(script)/gi, "<\\/$1")

export const messagePage = (title, detail) => {
    const page = document.implementation.createHTMLDocument("")
    page.body.style.cssText = "margin:0;background:#0a0a0c;color:#a1a1aa;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px;box-sizing:border-box"
    const box = page.createElement("div")
    const heading = page.createElement("h3")
    heading.textContent = title
    heading.style.cssText = "margin:0 0 8px;color:#e4e4e7"
    const text = page.createElement("p")
    text.textContent = detail
    text.style.cssText = "margin:0;font-size:13px;white-space:pre-wrap"
    box.append(heading, text)
    page.body.append(box)
    return `<!doctype html>${page.documentElement.outerHTML}`
}

// "project" is a file tree, or a Map of paths and contents for a shared project.
export const buildPreview = async (project, storage) => {
    const files = project instanceof Map ? project : collectFiles(project)
    const htmlPath = files.has("index.html") ? "index.html" : [...files.keys()].find((path) => path.endsWith("/index.html"))
    if (!htmlPath) {
        return messagePage("No index.html found", "The preview works with React + Vite projects and plain HTML, CSS and JavaScript.")
    }

    let versions = {}
    try {
        const manifest = JSON.parse(files.get("package.json") || "{}")
        versions = { ...manifest.devDependencies, ...manifest.dependencies }
    } catch {
        throw new Error("package.json isn't valid JSON.")
    }

    const page = new DOMParser().parseFromString(files.get(htmlPath), "text/html")
    const addStyle = (css, before) => {
        const style = page.createElement("style")
        if (/@tailwind\b|@import\s+["']tailwindcss/.test(css) || versions.tailwindcss) {
            style.type = "text/tailwindcss"
            if (!page.querySelector("script[data-tailwind]")) {
                const script = page.createElement("script")
                script.src = "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.1.13"
                script.dataset.tailwind = ""
                page.head.append(script)
            }
            const rest = css.replace(/@tailwind\s+\w+\s*;/g, "")
            css = rest === css ? css : `@import "tailwindcss";\n${rest}`
        }
        style.textContent = css
        if (before) before.replaceWith(style)
        else page.head.append(style)
    }

    let localStyles = 0
    for (const link of page.querySelectorAll('link[rel="stylesheet"][href]')) {
        const href = link.getAttribute("href")
        if (!isLocal(href)) continue
        const path = joinPath(htmlPath, href)
        if (files.has(path)) {
            addStyle(files.get(path), link)
            localStyles++
        } else link.remove()
    }

    let localScripts = 0
    for (const script of page.querySelectorAll("script[src]")) {
        const src = script.getAttribute("src")
        if (!isLocal(src)) continue
        const path = joinPath(htmlPath, src)
        if (!files.has(path)) throw new Error(`${htmlPath} loads "${src}", but that file doesn't exist.`)
        localScripts++
        const inline = page.createElement("script")
        if (script.type === "module" || /\.(jsx|tsx?)$/.test(path)) {
            const { modules, packages, styles, stylesheets } = await compile(files, path, versions)
            stylesheets.forEach((href) => {
                const link = page.createElement("link")
                link.rel = "stylesheet"
                link.href = href
                page.head.append(link)
            })
            styles.forEach((file) => addStyle(files.get(file)))
            inline.type = "module"
            inline.textContent = `preview.run(${inlineJson({ modules, packages, entry: path })})`
            script.replaceWith(inline)
        } else {
            inline.textContent = inlineScript(files.get(path))
            script.remove()
            // The original may sit in <head> with "defer"; inline scripts can't wait, so run it last.
            page.body.append(inline)
        }
    }

    // Small HTML projects sometimes forget to link their files, so include them anyway.
    if (!localScripts) {
        const paths = [...files.keys()]
        if (!localStyles) paths.filter((path) => path.endsWith(".css")).forEach((path) => addStyle(files.get(path)))
        if (!page.querySelector("script:not([src]):not([data-tailwind])")) {
            paths.filter((path) => SCRIPT.test(path) && path.endsWith(".js") && !CONFIG.test(path)).forEach((path) => {
                const inline = page.createElement("script")
                inline.textContent = inlineScript(files.get(path))
                page.body.append(inline)
            })
        }
    }

    const setup = page.createElement("script")
    setup.textContent = (storage ? `window.previewStorage = ${inlineJson(storage)};\n` : "") + inlineScript(runtime)
    page.head.prepend(setup)
    return `<!doctype html>${page.documentElement.outerHTML}`
}
