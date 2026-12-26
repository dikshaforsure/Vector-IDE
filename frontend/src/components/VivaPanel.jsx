import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { GraduationCap, Loader2 } from 'lucide-react'
import InlineText from './InlineText'
import { answerViva, getViva, startViva } from '../features/learning'
import { me } from '../features/me'
import { setUserData } from '../redux/userSlice'

const RESULTS = {
    "understood": { label: "Understood", color: "text-emerald-300" },
    "partly": { label: "Partly understood", color: "text-amber-300" },
    "not yet": { label: "Not yet", color: "text-red-300" },
}

function Question({ item, number, onAnswer, busy }) {
    const [text, setText] = useState("")
    const result = RESULTS[item.result]
    const open = item.triesLeft > 0
    return (
        <li className='space-y-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 text-[13px] text-zinc-300'>
            <p className='font-medium leading-relaxed text-zinc-100'>{number}. <InlineText text={item.question} /></p>
            {item.file && <p className='text-xs text-zinc-400'>Look at {item.file}</p>}
            {item.answer && <p className='rounded-md bg-white/[0.04] p-2 text-xs'>Your answer: {item.answer}</p>}
            {result && <div role="status">
                <p className={`text-xs font-semibold ${result.color}`}>{result.label}</p>
                <p className='mt-1 leading-relaxed'><InlineText text={item.feedback} /></p>
            </div>}
            {item.expected && <p className='border-t border-white/10 pt-2 text-xs leading-relaxed text-zinc-400'>A good answer: <InlineText text={item.expected} /></p>}
            {open && (
                <form onSubmit={(e) => { e.preventDefault(); onAnswer(text) }} className='space-y-2'>
                    <textarea
                        required minLength={15} maxLength={1500} rows={3} value={text}
                        onChange={(e) => setText(e.target.value)}
                        aria-label={`Answer to question ${number}`}
                        placeholder="Explain it in your own words"
                        className='w-full resize-y rounded-md border border-white/15 bg-white/[0.04] p-2 text-[13px] text-white outline-none placeholder:text-zinc-500 focus:border-sky-400/60'
                    />
                    <div className='flex items-center justify-between gap-2'>
                        <span className='text-xs text-zinc-400'>{item.triesLeft === 1 ? "1 try left" : `${item.triesLeft} tries`}</span>
                        <button disabled={busy || text.trim().length < 15} className='rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40'>
                            {busy ? "Checking…" : result ? "Try again" : "Check my answer"}
                        </button>
                    </div>
                </form>
            )}
        </li>
    )
}

function VivaPanel({ projectId, reloadTree }) {
    const [viva, setViva] = useState(undefined)
    // "start", or the number of the question being checked.
    const [busy, setBusy] = useState(null)
    const dispatch = useDispatch()

    useEffect(() => {
        let current = true
        getViva(projectId).then((data) => current && setViva(data || null))
        return () => { current = false }
    }, [projectId])

    const start = async () => {
        setBusy("start")
        const created = await startViva(projectId)
        if (created) setViva(created)
        const user = await me()
        if (user) dispatch(setUserData(user))
        setBusy(null)
    }

    const answer = async (index, text) => {
        setBusy(index)
        const updated = await answerViva(projectId, viva._id, index, text)
        if (updated) {
            setViva(updated)
            reloadTree()
        }
        setBusy(null)
    }

    if (viva === undefined) return <p className='mt-10 text-center text-xs text-zinc-400'>Loading…</p>

    const understood = viva?.questions.filter((item) => item.result === "understood").length
    return (
        <div className='flex-1 space-y-4 overflow-y-auto p-3'>
            {viva ? (
                <p className='text-xs text-zinc-300'>{understood} of {viva.questions.length} understood. The AI marks these and can be wrong, so use them to practise.</p>
            ) : (
                <div className='mt-8 text-center'>
                    <GraduationCap size={26} className='mx-auto mb-3 text-sky-300' />
                    <h3 className='text-sm font-medium text-zinc-100'>Can you explain your project?</h3>
                    <p className='mt-1.5 text-xs leading-relaxed text-zinc-400'>Practise with five questions about your own code. You get two tries for each.</p>
                </div>
            )}
            <ol className='space-y-3'>
                {viva?.questions.map((item, index) => (
                    <Question
                        key={`${viva._id}-${index}`} item={item} number={index + 1}
                        busy={busy === index} onAnswer={(text) => busy === null && answer(index, text)}
                    />
                ))}
            </ol>
            <button
                onClick={start} disabled={busy !== null}
                className='flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-[13px] font-medium text-white hover:bg-sky-500 disabled:opacity-40'
            >
                {busy === "start" && <Loader2 size={13} className='animate-spin' />}
                {busy === "start" ? "Reading your code…" : viva ? "New questions" : "Start practice viva"}
            </button>
            <p className='text-center text-xs text-zinc-400'>Usually 10–20 credits. Checking your answers is included.</p>
        </div>
    )
}

export default VivaPanel
