import { Bot, Undo2, User } from 'lucide-react'

// Changes made together, such as one AI task, are shown and undone together.
const groupByBatch = (changes) => {
    const groups = []
    for (const change of changes) {
        const last = groups.at(-1)
        if (change.batch && last?.batch === change.batch) last.changes.push(change)
        else groups.push({ batch: change.batch, actor: change.actor, date: change.createdAt || change.date, changes: [change] })
    }
    return groups
}

const linesBy = (changes, actor) => changes.filter((change) => change.actor === actor && !change.undone).reduce((sum, change) => sum + change.linesAdded, 0)

function ChangeList({ changes, onUndo, busy }) {
    const student = linesBy(changes, "student")
    const ai = linesBy(changes, "ai")
    const share = student + ai ? Math.round(student / (student + ai) * 100) : 0
    return (
        <div className='space-y-4'>
            <div>
                <div className='mb-1.5 flex justify-between text-xs text-zinc-300'>
                    <span>Student: {student} lines</span>
                    <span>AI: {ai} lines</span>
                </div>
                <div className='h-2 overflow-hidden rounded-full bg-violet-400' role="img" aria-label={`${share}% of the added lines are by the student`}>
                    <div className='h-full bg-sky-400' style={{ width: `${share}%` }} />
                </div>
            </div>
            <ol className='space-y-2'>
                {groupByBatch(changes).map(({ batch, actor, date, changes }, index) => {
                    const undone = changes.every((change) => change.undone)
                    const Icon = actor === "ai" ? Bot : User
                    return (
                        <li key={batch || index} className={`rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 ${undone ? "opacity-50" : ""}`}>
                            <div className='mb-1.5 flex items-center gap-2 text-xs'>
                                <Icon size={13} className={actor === "ai" ? "text-violet-300" : "text-sky-300"} />
                                <span className='font-medium text-zinc-200'>{actor === "ai" ? "AI" : "Student"}</span>
                                <time dateTime={date} className='text-zinc-400'>{new Date(date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time>
                                {undone && <span className='ml-auto text-zinc-400'>Undone</span>}
                                {onUndo && !undone && changes.every((change) => change.undoable) && (
                                    <button
                                        onClick={() => onUndo(batch)}
                                        disabled={busy}
                                        className='ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-zinc-300 hover:bg-white/10 hover:text-white disabled:opacity-40'
                                    >
                                        <Undo2 size={12} />Undo
                                    </button>
                                )}
                            </div>
                            <ul className='space-y-0.5 text-xs text-zinc-400'>
                                {changes.map((change, index) => (
                                    <li key={index} className='flex justify-between gap-3'>
                                        <span className='min-w-0 truncate'>{change.action} {change.name}</span>
                                        <span className='shrink-0'>+{change.linesAdded} −{change.linesRemoved}</span>
                                    </li>
                                ))}
                            </ul>
                        </li>
                    )
                })}
            </ol>
        </div>
    )
}

export default ChangeList
