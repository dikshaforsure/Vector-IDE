import { useEffect, useState } from 'react'
import { getChanges, refreshDocument, undoChanges } from '../features/learning'
import ChangeList from './ChangeList'

function HistoryPanel({ projectId, reloadTree, aiBusy }) {
    const [changes, setChanges] = useState(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let current = true
        getChanges(projectId).then((data) => current && setChanges(data || []))
        return () => { current = false }
    }, [projectId, aiBusy])

    const undo = async (batch) => {
        if (!window.confirm("Undo this change? The files go back to how they were before it.")) return
        setBusy(true)
        if (await undoChanges(projectId, batch)) {
            await refreshDocument(projectId)
            await reloadTree()
            setChanges(await getChanges(projectId) || [])
        }
        setBusy(false)
    }

    return (
        <div className='flex-1 overflow-y-auto p-3'>
            <p className='mb-4 text-xs leading-relaxed text-zinc-400'>
                Vector-IDE records which changes were made by you and which by the AI. Only you can see this, unless you share it.
            </p>
            {changes?.length
                ? <ChangeList changes={changes} onUndo={undo} busy={busy || aiBusy} />
                : <p className='mt-10 text-center text-xs text-zinc-400'>{changes ? "No changes yet." : "Loading…"}</p>}
        </div>
    )
}

export default HistoryPanel
