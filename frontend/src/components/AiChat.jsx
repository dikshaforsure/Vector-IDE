import { Bot, FileMinus, FilePen, FilePlus2, FolderPlus, Loader2, Send, Sparkles, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { AnimatePresence, motion } from "motion/react"
import { serverUrl } from '../utils/axios'
import { emit } from '../utils/events'
import { me } from '../features/me'
import { setUserData } from '../redux/userSlice'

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

function AiChat({ projectId, reloadTree }) {
    const [messages, setMessages] = useState([])
    const [message, setMessage] = useState("")
    const [loading, setLoading] = useState(false)
    const request = useRef(null)
    const end = useRef(null)
    const dispatch = useDispatch()

    const add = (item) => setMessages((prev) => [...prev, { id: crypto.randomUUID(), ...item }])

    useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [messages, loading])
    // Leaving the page also stops the AI on the server.
    useEffect(() => () => request.current?.abort(), [])

    const onEvent = (type, data) => {
        if (TOOL_META[type]) {
            reloadTree()
            add({ role: "tool", toolType: type, detail: (data.file || data.folder)?.name })
        }
        if (type === "message") add({ role: "assistant", content: data.content })
        if (type === "error") add({ role: "assistant", content: data.message, error: true })
    }

    const handleChat = async () => {
        const text = message.trim()
        if (!text || loading) return
        const history = messages
            .filter((item) => item.role !== "tool" && !item.error)
            .map(({ role, content }) => ({ role, content }))
        add({ role: "user", content: text })
        setMessage("")
        setLoading(true)
        request.current = new AbortController()
        try {
            // The server pauses long tasks before its time limit. Each round continues the last one.
            let body = { projectId, message: text, history }
            while (body) {
                const response = await fetch(`${serverUrl}/api/ai/chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
                    credentials: "include",
                    body: JSON.stringify(body),
                    signal: request.current.signal
                })
                if (response.status === 401) return emit("logged-out")
                if (!response.ok) {
                    const data = await response.json().catch(() => null)
                    throw new Error(data?.message || "The AI request failed. Try again.")
                }
                let finished = false
                body = null
                await readEvents(response.body, (type, data) => {
                    if (type === "continue") body = { projectId, runId: data.runId }
                    if (type === "done" || type === "error") finished = true
                    onEvent(type, data)
                })
                if (!body && !finished) throw new Error("The connection was lost. The changes so far are saved.")
            }
            // Each message costs credits, so show the new balance.
            const user = await me()
            if (user) dispatch(setUserData(user))
        } catch (error) {
            if (error.name === "AbortError") return
            const offline = error instanceof TypeError
            add({ role: "assistant", content: offline ? "The connection was lost. Try again." : error.message, error: true })
        } finally {
            setLoading(false)
        }
    }
    return (
        <div className='flex w-80 shrink-0 flex-col border-l border-white/[0.06] bg-[#111113]/90 backdrop-blur-xl'>
            <div className='flex h-10 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3'>
                <span className='text-xs font-semibold tracking-wider text-zinc-300'>Vector-IDE Chat</span>
            </div>

            <div className='flex-1 space-y-3 overflow-y-auto p-3'>
                {messages.length == 0 && (
                    <div className='mt-10 text-center'>
                        <div className='mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]'>
                            <Sparkles size={22} className="text-zinc-600" />
                        </div>
                        <p className='text-sm font-medium text-zinc-400'>What do you want to build?</p>
                        <p className='mt-1.5 text-xs text-zinc-600'>Ask me to create or modify files.</p>
                    </div>
                )}

                <AnimatePresence initial={false}>
                    {messages.map((msg) => {
                        if (msg.role == "tool") {
                            return (
                                <ToolBadge key={msg.id} toolType={msg.toolType} detail={msg.detail} />
                            )
                        }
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
                                    <p className='whitespace-pre-wrap leading-relaxed'>{msg.content}</p>

                                </div>

                            </motion.div>
                        )
                    })}
                </AnimatePresence>

                {loading && (
                    <div className="flex items-center gap-2 pl-8 text-xs text-zinc-500">
                        <Loader2 size={13} className="animate-spin"/>
                        <span>AI is working…</span>
                    </div>
                )}
                <div ref={end} />


            </div>

            <div className="border-t border-white/[0.06] p-3">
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
            </div>



        </div>
    )
}

export default AiChat
