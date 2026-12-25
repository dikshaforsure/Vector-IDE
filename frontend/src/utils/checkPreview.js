import { buildPreview } from './buildPreview'

const LIMIT_MS = 12_000

// Runs a project out of sight and returns the errors it reports, so the AI can fix them.
export const checkPreview = async (tree) => {
    let html
    try {
        html = await buildPreview(tree)
    } catch (error) {
        return [error.message]
    }
    const frame = document.createElement("iframe")
    // Never add allow-same-origin: project code could then act as the logged-in user. Without
    // allow-modals, alert() can't interrupt the student during the check.
    frame.sandbox = "allow-scripts allow-forms"
    frame.title = "Preview check"
    frame.tabIndex = -1
    frame.ariaHidden = "true"
    // Browsers slow down frames that are outside the page, so it is see-through instead.
    frame.style.cssText = "position:fixed;left:0;top:0;width:900px;height:650px;border:0;opacity:0;pointer-events:none;z-index:-1"
    frame.srcdoc = html

    const errors = new Set()
    let listen
    try {
        await new Promise((resolve) => {
            const timer = setTimeout(resolve, LIMIT_MS)
            listen = ({ source, data }) => {
                // The project's own code can send anything, so only short text is accepted.
                if (source !== frame.contentWindow || data?.from !== "vector-preview") return
                if (typeof data.error === "string" && errors.size < 3) errors.add(data.error.slice(0, 300))
                if (data.ready) {
                    if (data.blank && !errors.size) errors.add("The page is blank. Nothing visible was drawn after it loaded.")
                    clearTimeout(timer)
                    resolve()
                }
            }
            window.addEventListener("message", listen)
            document.body.append(frame)
        })
    } finally {
        window.removeEventListener("message", listen)
        frame.remove()
    }
    return [...errors]
}
