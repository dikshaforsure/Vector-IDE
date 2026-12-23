import { useState } from 'react'
import { createPortal } from "react-dom"
import { motion } from "motion/react"
import { ChevronRight, FilePlus2, FolderClosed, FolderOpen, FolderPlus, Pencil, Trash } from 'lucide-react'
import { getFileIcon, getFolderColor } from '../utils/customizeIcon'
import { languageOf } from '../utils/language'
import { createFile, createFolder, deleteFile, updateFile } from '../features/file'

function NameInput({ label, initial = "", onSubmit, onCancel }) {
    const [value, setValue] = useState(initial)
    return (
        <div className='py-1 pl-1'>
            <input
                autoFocus
                aria-label={label}
                placeholder={label}
                value={value}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setValue(e.target.value)}
                onBlur={onCancel}
                onKeyDown={(e) => {
                    if (e.key === "Escape") onCancel()
                    if (e.key === "Enter" && value.trim()) onSubmit(value.trim())
                }}
                className="w-full rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/15"
            />
        </div>
    )
}

function MenuItem({ icon: Icon, children, onClick }) {
    return (
        <button
            onClick={onClick}
            className="mx-1 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
            <Icon size={13} />
            {children}
        </button>
    )
}

function Folder({ projectId, reloadTree, node, openFile }) {
    const isFolder = node.type === "folder"
    const isRoot = node.parentId == null
    // The root starts open so a project never looks empty.
    const [open, setOpen] = useState(isRoot)
    const [menu, setMenu] = useState(null)
    // "file", "folder" or "rename" while a name is being typed.
    const [editing, setEditing] = useState(null)

    const create = async (name) => {
        const save = editing === "folder" ? createFolder : createFile
        setEditing(null)
        await save({ projectId, name, parentId: node._id, language: languageOf(name) })
        await reloadTree()
    }

    const rename = async (name) => {
        setEditing(null)
        if (name === node.name) return
        await updateFile({ id: node._id, name })
        await reloadTree()
    }

    const remove = async () => {
        setMenu(null)
        const what = isFolder ? `the folder "${node.name}" and everything in it` : `"${node.name}"`
        if (!window.confirm(`Delete ${what}?`)) return
        await deleteFile(node._id)
        await reloadTree()
    }

    const startCreating = (type) => {
        setMenu(null)
        setOpen(true)
        setEditing(type)
    }

    const { icon: FileIcon, color } = isFolder
        ? { icon: open ? FolderOpen : FolderClosed, color: getFolderColor(node.name) }
        : getFileIcon(node.name)

    return (
        <div className='relative'>
            {editing === "rename" ? (
                <NameInput label="New name" initial={node.name} onSubmit={rename} onCancel={() => setEditing(null)} />
            ) : (
                <div
                    className="group flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.05]"
                    onContextMenu={(e) => {
                        e.preventDefault()
                        // Keeps the menu on screen near the right and bottom edges.
                        setMenu({ x: Math.min(e.clientX, window.innerWidth - 216), y: Math.min(e.clientY, window.innerHeight - 190) })
                    }}
                >
                    <button
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        aria-expanded={isFolder ? open : undefined}
                        onClick={() => isFolder ? setOpen(!open) : openFile(node)}
                    >
                        {isFolder && <ChevronRight size={14} className={`shrink-0 text-zinc-500 transition-transform ${open ? "rotate-90" : ""}`} />}
                        <FileIcon size={isFolder ? 16 : 13} className={`shrink-0 ${color}`} />
                        <span className='truncate text-[13px] text-zinc-300 transition-colors group-hover:text-white'>{node.name}</span>
                    </button>

                    {isFolder && (
                        <div className='flex items-center gap-0.5 md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100'>
                            <button aria-label={`New file in ${node.name}`} title="New file" onClick={() => startCreating("file")} className="rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white">
                                <FilePlus2 size={13} />
                            </button>
                            <button aria-label={`New folder in ${node.name}`} title="New folder" onClick={() => startCreating("folder")} className="rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white">
                                <FolderPlus size={13} />
                            </button>
                        </div>
                    )}
                </div>
            )}

            {menu && createPortal(
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null) }} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 0.14, ease: "easeOut" }}
                        className="fixed z-50 w-52 rounded-xl border border-white/[0.08] bg-[#17171a]/95 py-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
                        style={{ left: menu.x, top: menu.y }}
                    >
                        {isFolder && (
                            <>
                                <MenuItem icon={FilePlus2} onClick={() => startCreating("file")}>New File</MenuItem>
                                <MenuItem icon={FolderPlus} onClick={() => startCreating("folder")}>New Folder</MenuItem>
                                <div className='my-1 h-px bg-white/[0.08]' />
                            </>
                        )}
                        <MenuItem icon={Pencil} onClick={() => { setMenu(null); setEditing("rename") }}>Rename</MenuItem>
                        {!isRoot && <MenuItem icon={Trash} onClick={remove}>Delete</MenuItem>}
                    </motion.div>
                </>, document.body
            )}

            {isFolder && open && (
                <div className="ml-5 border-l border-white/[0.05] pl-1">
                    {(editing === "file" || editing === "folder") && (
                        <NameInput label={editing === "file" ? "File name" : "Folder name"} onSubmit={create} onCancel={() => setEditing(null)} />
                    )}
                    {node.children.map((child) => (
                        <Folder key={child._id} projectId={projectId} openFile={openFile} reloadTree={reloadTree} node={child} />
                    ))}
                </div>
            )}
        </div>
    )
}

export default Folder
