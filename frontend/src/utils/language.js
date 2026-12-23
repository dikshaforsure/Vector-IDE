// Monaco needs language names, not file extensions.
const LANGUAGES = {
    js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
    ts: "typescript", tsx: "typescript", py: "python", md: "markdown", yml: "yaml",
    sh: "shell", rb: "ruby", rs: "rust", cs: "csharp", kt: "kotlin", htm: "html", svg: "xml",
}

export const languageOf = (name = "") => {
    const extension = name.includes(".") ? name.split(".").pop().toLowerCase() : ""
    return LANGUAGES[extension] || extension || "plaintext"
}
