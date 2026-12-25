import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import ChangeList from '../components/ChangeList'
import InlineText from '../components/InlineText'
import Markdown from '../components/Markdown'
import { getShared, reportShared } from '../features/learning'
import { buildPreview, messagePage } from '../utils/buildPreview'

const MAX_STORAGE = 200_000

// What the visitor saved in this project. Kept in the visitor's own browser.
const storageKey = (slug) => `shared:${slug}`
const loadStorage = (slug) => {
    try {
        return JSON.parse(localStorage.getItem(storageKey(slug))) || {}
    } catch {
        return {}
    }
}

function App({ files, slug }) {
    const [html, setHtml] = useState("")
    const frame = useRef(null)

    useEffect(() => {
        let current = true
        buildPreview(new Map(files.map((file) => [file.path, file.content])), loadStorage(slug))
            .catch((error) => messagePage("This project can't run", error.message))
            .then((page) => current && setHtml(page))
        return () => { current = false }
    }, [files, slug])

    useEffect(() => {
        const listen = ({ source, data }) => {
            // The project's code can send anything. It may only fill its own small space.
            if (!frame.current || source !== frame.current.contentWindow) return
            if (data?.from !== "vector-preview" || !data.storage || typeof data.storage !== "object") return
            try {
                const text = JSON.stringify(data.storage)
                if (text.length <= MAX_STORAGE) localStorage.setItem(storageKey(slug), text)
            } catch { /* The browser's storage is full or turned off. */ }
        }
        window.addEventListener("message", listen)
        return () => window.removeEventListener("message", listen)
    }, [slug])

    if (!html) return <div className='flex flex-1 items-center justify-center'><Loader2 className='animate-spin text-zinc-400' aria-label="Loading" /></div>
    // Never add allow-same-origin: a stranger's code could then act as the visitor.
    return <iframe ref={frame} title="Shared project" srcDoc={html} sandbox="allow-scripts allow-forms allow-modals" referrerPolicy="no-referrer" className='w-full flex-1 border-0 bg-white' />
}

function Code({ files }) {
    const [path, setPath] = useState(files[0].path)
    return (
        <div className='flex min-h-0 flex-1 flex-col'>
            <label className='border-b border-white/10 p-3 text-xs text-zinc-300'>
                File{" "}
                <select value={path} onChange={(e) => setPath(e.target.value)} className='ml-2 rounded-md border border-white/15 bg-[#16161a] px-2 py-1.5 text-[13px] text-white'>
                    {files.map((file) => <option key={file.path}>{file.path}</option>)}
                </select>
            </label>
            <pre tabIndex={0} className='flex-1 overflow-auto p-4 text-[13px] leading-relaxed text-zinc-300'><code>{files.find((file) => file.path === path).content}</code></pre>
        </div>
    )
}

function Viva({ viva, date }) {
    return (
        <div className='mx-auto w-full max-w-2xl space-y-4 p-6 text-[14px] text-zinc-300'>
            <p>Practice viva from {new Date(date).toLocaleDateString([], { dateStyle: "medium" })}: {viva.filter((item) => item.result === "understood").length} of {viva.length} answers understood. An AI marked these answers and can be wrong, so ask your own questions too.</p>
            {viva.map((item, index) => (
                <div key={index} className='rounded-lg border border-white/10 bg-white/[0.03] p-4'>
                    <p className='font-medium text-white'><InlineText text={item.question} /></p>
                    <p className='mt-2 break-words'>“{item.answer}”</p>
                    <p className='mt-2 text-xs text-zinc-400'>Result: {item.result}</p>
                </div>
            ))}
        </div>
    )
}

function SharedProject() {
    const { slug } = useParams()
    const [project, setProject] = useState(null)
    const [tab, setTab] = useState("app")
    const [reported, setReported] = useState(false)

    useEffect(() => {
        let current = true
        getShared(slug).then((data) => current && setProject(data))
        return () => { current = false }
    }, [slug])

    const tabs = useMemo(() => project && !project.failed ? [
        ["app", "Project"], ["code", "Code"],
        project.document && ["document", "How it works"],
        project.history.length && ["history", "History"],
        project.viva.length && ["viva", "Viva"],
    ].filter(Boolean) : [], [project])

    const report = async () => {
        if (!window.confirm("Report this project as harmful or misleading?")) return
        if (await reportShared(slug)) setReported(true)
    }

    if (!project) return <div className='flex h-screen items-center justify-center bg-[#0a0a0c]'><Loader2 className='animate-spin text-zinc-400' aria-label="Loading" /></div>
    // A plain link, because this page has stricter security rules than the rest of the app.
    if (project.failed) return (
        <main className='flex h-screen flex-col items-center justify-center gap-4 bg-[#0a0a0c] p-6 text-center text-zinc-300'>
            <h1 className='text-lg font-semibold text-white'>{project.missing ? "This project isn't shared" : "Couldn't load this project"}</h1>
            <p>{project.missing ? "The link may be wrong, or its owner stopped sharing it." : "Check your connection and reload the page."}</p>
            <a href="/" className='rounded-lg bg-white px-4 py-2 text-sm font-medium text-zinc-900'>Go to Vector-IDE</a>
        </main>
    )

    return (
        <main className='flex h-screen flex-col bg-[#0a0a0c]'>
            <header className='flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 bg-[#111113] px-4 py-2.5'>
                <div className='min-w-0'>
                    <h1 className='truncate text-sm font-semibold text-white'>{project.title}</h1>
                    <p className='text-xs text-zinc-400'>{project.author ? `By ${project.author}, made` : "Made"} with <a href="/" className='underline hover:text-white'>Vector-IDE</a></p>
                </div>
                <nav className='flex flex-wrap gap-1' aria-label="Parts of this project">
                    {tabs.map(([key, label]) => (
                        <button key={key} onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === key ? "bg-white/15 text-white" : "text-zinc-300 hover:bg-white/10"}`}>{label}</button>
                    ))}
                </nav>
                <button onClick={report} disabled={reported} className='ml-auto rounded-md px-2 py-1.5 text-xs text-zinc-300 hover:bg-white/10'>{reported ? "Reported. Thank you." : "Report"}</button>
            </header>
            <p className='bg-amber-300/10 px-4 py-1.5 text-xs text-amber-100'>A student made this project. Don't enter real passwords or payment details.</p>
            {/* Stays loaded, so switching tabs doesn't restart it. */}
            <div className={`min-h-0 flex-1 flex-col ${tab === "app" ? "flex" : "hidden"}`}><App files={project.files} slug={slug} /></div>
            {tab === "code" && <Code files={project.files} />}
            {tab === "document" && <div className='flex-1 overflow-y-auto'><Markdown text={project.document} /></div>}
            {tab === "history" && <div className='flex-1 overflow-y-auto'><div className='mx-auto max-w-2xl p-6'><ChangeList changes={project.history} /></div></div>}
            {tab === "viva" && <div className='flex-1 overflow-y-auto'><Viva viva={project.viva} date={project.vivaDate} /></div>}
        </main>
    )
}

export default SharedProject
