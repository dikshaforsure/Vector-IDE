import { Bot, CircleCheck, FileMinus, FilePen, FilePlus2, FolderPlus, Info, Loader2, Send, Sparkles, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { AnimatePresence, motion } from "motion/react"
import { serverUrl } from '../utils/axios'
import { emit } from '../utils/events'
import { me } from '../features/me'
import { setUserData } from '../redux/userSlice'
import { getChat } from '../features/learning'
import { checkPreview } from '../utils/checkPreview'
import InlineText from './InlineText'
import HistoryPanel from './HistoryPanel'
import PlanCard from './PlanCard'
import VivaPanel from './VivaPanel'

const TABS = { chat: "Chat", history: "History", viva: "Viva" }

const TOOL_META = {
    folder_created: { icon: FolderPlus, color: "text-sky-400", label: "Created folder" },
    file_created: { icon: FilePlus2, color: "text-emerald-400", label: "Created file" },
    file_updated: { icon: FilePen, color: "text-amber-400", label: "Updated file" },
    file_deleted: { icon: FileMinus, color: "text-red-400", label: "File deleted" },
};

const ToolBadge = ({ toolType, detail }) => {
    const meta = TOOL_META[toolType]
    if (!meta) return null;
    const Icon = meta.icon
    return (
        <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-center"

        >
            <div className='flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11.5px] text-zinc-400'>
                <Icon size={14} className={`${meta.color}`} />
                <span >{meta.label}</span>
                {detail && <span className='text-zinc-600'>&middot; {detail}</span>}
            </div>

        </motion.div>
    )
}



const StepCard = ({ content }) => {
    const [step, explanation] = content.split("\n")
    return (
        <div className='flex gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-[13px]'>
            <CircleCheck size={15} className='mt-0.5 shrink-0 text-emerald-400' />
            <div>
                <p className='font-medium text-zinc-100'>{step}</p>
                <p className='mt-1 leading-relaxed text-zinc-300'>{explanation}</p>
            </div>
        </div>
    )
}

const Notice = ({ children }) => (
    <p className='flex gap-2 px-1 text-xs leading-relaxed text-zinc-400'><Info size={13} className='mt-0.5 shrink-0' /><span className='min-w-0 break-words'>{children}</span></p>
)

// Reads the server's event stream and calls onEvent for each complete event.
const readEvents = async (body, onEvent) => {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    while (true) {
        const { value, done } = await reader.read()
        if (done) return
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split("\n\n")
        // The last piece may be cut off, so keep it for the next chunk.
        buffer = events.pop()
        for (const event of events) {
            const type = /^event:(.*)$/m.exec(event)?.[1].trim()
            const data = /^data:(.*)$/m.exec(event)?.[1]
            if (type && data) onEvent(type, JSON.parse(data))
        }
    }
}

function AiChat({ projectId, reloadTree, onBuilt }) {
    const [tab, setTab] = useState("chat")
    const [messages, setMessages] = useState([])
    const [message, setMessage] = useState("")
    // What the AI is doing right now. Empty when it is idle.
    const [work, setWork] = useState("")
    const request = useRef(null)
    const end = useRef(null)
    const dispatch = useDispatch()
    const loading = Boolean(work)

    const add = (item) => setMessages((prev) => [...prev, { id: crypto.randomUUID(), ...item }])

    useEffect(() => {
        let current = true
        // Anything sent while the saved chat was loading stays below it.
        getChat(projectId).then((saved) => current && saved && setMessages((prev) => [...saved, ...prev]))
        return () => { current = false }
    }, [projectId])
    useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [messages, work, tab])
    // Leaving the page also stops the AI on the server.
    useEffect(() => () => request.current?.abort(), [])

    const onEvent = (type, data) => {
        if (TOOL_META[type]) reloadTree()
        if (TOOL_META[type] || type === "step_done") add({ role: "tool", toolType: type, content: data.content })
        if (type === "plan") add({ role: "plan", plan: data.plan })
        if (type === "notice") add({ role: "notice", content: data.content })
        if (type === "message") add({ role: "assistant", content: data.content })
        if (type === "error") add({ role: "assistant", content: data.message, error: true })
    }

    // Runs one task to its end. The server pauses long tasks before its time limit, and each
    // round continues the last one. Returns what the server said when it was done.
    const runTask = async (body) => {
        let result = null
        while (body) {
            const response = await fetch(`${serverUrl}/api/ai/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
                credentials: "include",
                body: JSON.stringify({ projectId, ...body }),
                signal: request.current.signal
            })
            if (response.status === 401) {
                emit("logged-out")
                return null
            }
            if (!response.ok) {
                const data = await response.json().catch(() => null)
                throw new Error(data?.message || "The AI request failed. Try again.")
            }
            let finished = false
            body = null
            await readEvents(response.body, (type, data) => {
                if (type === "continue") body = { runId: data.runId }
                if (type === "done") result = data
                if (type === "done" || type === "error") finished = true
                onEvent(type, data)
            })
            if (!body && !finished) throw new Error("The connection was lost. The changes so far are saved.")
        }
        return result
    }

    const start = async (body) => {
        request.current = new AbortController()
        const { signal } = request.current
        setWork(body.planId ? "Building your project…" : "Thinking…")
        try {
            let done = await runTask(body)
            // Set by the server when files changed and it still accepts reports from the preview.
            while (done?.repairId) {
                setWork("Checking the preview…")
                const tree = await reloadTree()
                const errors = tree ? await checkPreview(tree) : []
                if (signal.aborted) return
                if (!errors.length) break
                setWork("Fixing a problem in the preview…")
                add({ role: "notice", content: `The preview reported: ${errors[0]}` })
                done = await runTask({ repairId: done.repairId, errors })
            }
            if (done && body.planId) {
                setMessages((prev) => prev.map((item) => item.plan?._id === body.planId
                    ? { ...item, plan: { ...item.plan, status: "approved", decisions: item.plan.decisions.map((decision, index) => ({ ...decision, ...body.choices[index] })) } }
                    : item))
                onBuilt()
            }
            // The task used credits, so show the new balance.
            const user = await me()
            if (user) dispatch(setUserData(user))
        } catch (error) {
            if (signal.aborted) return
            const offline = error instanceof TypeError
            add({ role: "assistant", content: offline ? "The connection was lost. Try again." : error.message, error: true })
        } finally {
            if (!signal.aborted) {
                reloadTree()
                setWork("")
            }
        }
    }

    const handleChat = () => {
        const text = message.trim()
        if (!text || loading) return
        add({ role: "user", content: text })
        setMessage("")
        start({ message: text })
    }
    const build = (planId, choices) => !loading && start({ planId, choices })

    return (
        <div className='flex w-full shrink-0 flex-col md:w-88 border-l border-white/[0.06] bg-[#111113]/90 backdrop-blur-xl'>
            <div role="tablist" aria-label="AI tools" className='flex h-10 shrink-0 border-b border-white/[0.06] px-2'>
                {Object.entries(TABS).map(([key, label]) => (
                    <button
                        key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                        className={`border-b-2 px-3 text-xs font-semibold ${tab === key ? "border-sky-400 text-white" : "border-transparent text-zinc-400 hover:text-zinc-200"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {tab === "history" && <HistoryPanel projectId={projectId} reloadTree={reloadTree} aiBusy={loading} />}
            {tab === "viva" && <VivaPanel projectId={projectId} reloadTree={reloadTree} />}

            <div className={`flex-1 space-y-3 overflow-y-auto p-3 ${tab === "chat" ? "" : "hidden"}`}>
                {messages.length == 0 && (
                    <div className='mt-10 text-center'>
                        <div className='mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]'>
                            <Sparkles size={22} className="text-zinc-600" />
                        </div>
                        <p className='text-sm font-medium text-zinc-400'>What do you want to build?</p>
                        <p className='mt-1.5 text-xs text-zinc-400'>Describe it in your own words. The AI shows you a plan before it builds.</p>
                    </div>
                )}

                <AnimatePresence initial={false}>
                    {messages.map((msg) => {
                        if (msg.role == "tool") return msg.toolType === "step_done"
                            ? <StepCard key={msg.id} content={msg.content} />
                            : <ToolBadge key={msg.id} toolType={msg.toolType} detail={msg.content} />
                        if (msg.role == "notice") return <Notice key={msg.id}>{msg.content}</Notice>
                        if (msg.role == "plan") return msg.plan && (
                            <PlanCard key={`${msg.id}-${msg.plan.status}`} plan={msg.plan} onBuild={build} busy={loading} />
                        )
                        const isUser = msg.role == "user"
                        return (
                            <motion.div
                                key={msg.id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.15 }}
                                className={`flex items-start gap-2 ${isUser ? "flex-row-reverse" : ""}`}
                            >
                                <div
                                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${isUser
                                        ? "bg-white/10 text-zinc-300"
                                        : "bg-gradient-to-br from-sky-400 to-violet-400 text-white"
                                        }`}

                                >
                                    {isUser ? <User size={12} /> : <Bot size={12} />}
                                </div>

                                <div className={`max-w-[85%] rounded-xl px-3 py-2 text-[13px] ${isUser
                                        ? "bg-gradient-to-b from-sky-500 to-sky-600 text-white"
                                        : msg.error
                                            ? "border border-red-500/20 bg-red-500/10 text-red-300"
                                            : "border border-white/[0.06] bg-white/[0.03] text-zinc-300"
                                    }`}
                                >
                                    <p className='whitespace-pre-wrap leading-relaxed wrap-anywhere'><InlineText text={msg.content} /></p>

                                </div>

                            </motion.div>
                        )
                    })}
                </AnimatePresence>

                {loading && (
                    <div className="flex items-center gap-2 pl-8 text-xs text-zinc-500">
                        <Loader2 size={13} className="animate-spin"/>
                        <span role="status">{work}</span>
                    </div>
                )}
                <div ref={end} />


            </div>

            <div className={`border-t border-white/[0.06] p-3 ${tab === "chat" ? "" : "hidden"}`}>
                <div className='flex items-end gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 transition-colors focus-within:border-sky-400/40'>
                    <textarea
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault()
                                handleChat()
                            }
                        }}
                        value={message}
                        maxLength={8000}
                        aria-label="Message to the AI"
                        placeholder="Ask AI to build something..."
                        rows={2}
                        className="flex-1 resize-none bg-transparent text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600"

                    />
                    <motion.button
                        onClick={handleChat}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        disabled={loading || !message.trim()}
                        aria-label="Send"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-opacity hover:from-sky-400 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-40"

                    >
                        {loading?<Loader2 size={13} className="animate-spin"/>:<Send size={14} />}
                        
                    </motion.button>
                </div>
                <p className='mt-2 text-[11px] text-zinc-400'>Small questions cost a few credits, bigger work costs more. Don't paste passwords or private keys.</p>
            </div>
        </div>
    )
}

export default AiChat
