import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { on } from '../utils/events'

function Toast() {
    const [message, setMessage] = useState("")

    useEffect(() => on("error", setMessage), [])
    useEffect(() => {
        if (!message) return
        const timer = setTimeout(() => setMessage(""), 6000)
        return () => clearTimeout(timer)
    }, [message])

    if (!message) return null
    return (
        <div role="alert" className='fixed bottom-5 left-1/2 z-[200] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg border border-red-500/30 bg-[#2a1215] px-4 py-3 text-[13px] text-red-100 shadow-xl'>
            <span>{message}</span>
            <button onClick={() => setMessage("")} aria-label="Dismiss" className='rounded p-0.5 text-red-200 hover:bg-white/10'>
                <X size={14} />
            </button>
        </div>
    )
}

export default Toast
