import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Check, Copy, Download, ExternalLink, X } from 'lucide-react'
import { getPublication, publish, unpublish } from '../features/learning'
import { collectFiles } from '../utils/buildPreview'

const EXTRAS = {
    document: ["PROJECT.md", "How the project works, with your decisions and reasons"],
    history: ["History", "Which changes were made by you and which by the AI"],
    viva: ["Practice viva", "The questions, your answers and the results"],
}

const download = async (tree) => {
    const { strToU8, zipSync } = await import("fflate")
    const files = Object.fromEntries([...collectFiles(tree)].map(([path, content]) => [path, strToU8(content)]))
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([zipSync(files)], { type: "application/zip" }))
    link.download = `${tree[0]?.name || "project"}.zip`
    link.click()
    URL.revokeObjectURL(link.href)
}

function ShareModal({ projectId, tree, hasDrafts, onClose }) {
    const { userData } = useSelector((state) => state.user)
    const dialog = useRef(null)
    const [shared, setShared] = useState(null)
    const [author, setAuthor] = useState(userData?.name || "")
    const [show, setShow] = useState({ document: true, history: false, viva: false })
    const [busy, setBusy] = useState(true)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        dialog.current.showModal()
        getPublication(projectId).then((data) => {
            if (data) {
                setShared(data)
                setAuthor(data.author)
                setShow(data.show)
            }
            setBusy(false)
        })
    }, [projectId])

    const url = shared && `${window.location.origin}/p/${shared.slug}`
    const save = async (e) => {
        e.preventDefault()
        setBusy(true)
        const data = await publish(projectId, { author, show })
        if (data) setShared(data)
        setBusy(false)
    }
    const stop = async () => {
        if (!window.confirm("Stop sharing? The link will stop working for everyone.")) return
        setBusy(true)
        if (await unpublish(projectId)) setShared(null)
        setBusy(false)
    }
    const copy = async () => {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <dialog
            ref={dialog} onClose={onClose} aria-labelledby="share-title"
            className='m-auto w-[min(440px,calc(100vw-24px))] rounded-2xl border border-white/10 bg-[#16161a] p-5 text-[13px] text-zinc-300 backdrop:bg-black/60'
        >
            <div className='mb-4 flex items-center justify-between'>
                <h2 id="share-title" className='text-base font-semibold text-white'>Share your project</h2>
                <button onClick={() => dialog.current.close()} aria-label="Close" className='rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white'><X size={16} /></button>
            </div>

            {shared && !shared.hidden && (
                <div className='mb-4 rounded-lg border border-emerald-400/25 bg-emerald-400/[0.06] p-3'>
                    <p className='mb-2 text-xs text-zinc-300'>Shared on {new Date(shared.publishedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}. Later edits stay private until you update it.</p>
                    <p className='break-all font-medium text-white'>{url}</p>
                    <div className='mt-2.5 flex flex-wrap gap-2'>
                        <button onClick={copy} className='flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/15'>{copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy link"}</button>
                        <a href={url} target="_blank" rel="noreferrer" className='flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/15'><ExternalLink size={12} />Open</a>
                    </div>
                </div>
            )}
            {shared?.hidden && <p role="alert" className='mb-4 rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-red-200'>This project was reported several times, so its link is hidden until it has been checked.</p>}

            <form onSubmit={save} className='space-y-4'>
                <p>Anyone with the link can use your project and read its code.</p>
                <label className='block text-xs font-medium text-zinc-200'>
                    Name to show (optional)
                    <input value={author} maxLength={60} onChange={(e) => setAuthor(e.target.value)} className='mt-1.5 w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-[13px] text-white outline-none focus:border-sky-400/60' />
                </label>
                <fieldset className='space-y-2.5'>
                    <legend className='mb-2 text-xs font-medium text-zinc-200'>Also show</legend>
                    {Object.entries(EXTRAS).map(([key, [title, detail]]) => (
                        <label key={key} className='flex cursor-pointer gap-2.5'>
                            <input type="checkbox" checked={show[key]} onChange={(e) => setShow({ ...show, [key]: e.target.checked })} className='mt-0.5 accent-sky-400' />
                            <span><span className='font-medium text-zinc-100'>{title}</span><span className='block text-xs text-zinc-400'>{detail}</span></span>
                        </label>
                    ))}
                </fieldset>
                {hasDrafts && <p className='text-xs text-amber-300'>You have unsaved changes. Save them first if you want to share them.</p>}
                <div className='flex flex-wrap items-center gap-2 border-t border-white/10 pt-4'>
                    <button disabled={busy} className='rounded-lg bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-40'>{busy ? "Please wait…" : shared ? "Update the link" : "Create link"}</button>
                    {shared && !shared.hidden && <button type="button" onClick={stop} disabled={busy} className='rounded-lg px-3 py-2 text-red-300 hover:bg-red-400/10 disabled:opacity-40'>Stop sharing</button>}
                    <button type="button" onClick={() => download(tree)} className='ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-zinc-200 hover:bg-white/10'><Download size={13} />Download</button>
                </div>
            </form>
        </dialog>
    )
}

export default ShareModal
