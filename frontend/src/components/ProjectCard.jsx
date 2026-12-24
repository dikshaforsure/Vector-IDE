import { useState } from 'react'
import { motion } from "motion/react"
import { Star, Trash2 } from 'lucide-react'
import { deleteProject, toggleStar } from '../features/project'
import { useDispatch } from 'react-redux'
import { setDeleteProject, starProject } from '../redux/projectSlice'
import { useNavigate } from 'react-router-dom'
function ProjectCard({ project }) {
    const [loadingStar, setLoadingStar] = useState(false)
    const [loadingDelete, setLoadingDelete] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const dispatch = useDispatch()
    const navigate=useNavigate()
    const handleToggleStar = async (e) => {
        // The card itself opens the project.
        e.stopPropagation()
        setLoadingStar(true)
        const saved = await toggleStar(project._id)
        setLoadingStar(false)
        if (saved) dispatch(starProject(project._id))
    }
    const handleDelete = async () => {
        setLoadingDelete(true)
        const deleted = await deleteProject(project._id)
        setLoadingDelete(false)
        if (deleted) dispatch(setDeleteProject(project._id))
    }


    return (
        <motion.div
            initial={{
                opacity: 0,
                y: 8,
            }}
            animate={{
                opacity: 1,
                y: 0,
            }}
            exit={{
                opacity: 0,
                scale: 0.97,
            }}
            whileHover={{
                y: -3,
            }}
            transition={{
                duration: 0.18,
                ease: "easeOut",
            }}
            onClick={()=>{
                navigate(`/project/${project?._id}`)
            }}
            className="group relative cursor-pointer rounded-2xl border border-black/[0.06] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] dark:border-white/[0.07] dark:bg-white/[0.03] dark:shadow-none dark:hover:border-white/[0.14] dark:hover:bg-white/[0.045]"
        >

            <motion.button
                aria-label={project.starred ? "Remove star" : "Star project"}
                whileTap={{
                    scale: 0.9,
                }}
                disabled={loadingStar}
                onClick={handleToggleStar}
                className={`absolute right-4 top-4 rounded-md p-1 transition-opacity hover:text-amber-400 ${project.starred ? "opacity-100 text-amber-400" : "text-zinc-400 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 dark:text-zinc-500"} ${loadingStar ? "cursor-wait opacity-60" : ""}`}

            >
                <Star
                    size={15}
                    className={
                        project.starred
                            ? "fill-amber-400 text-amber-400"
                            : ""
                    }

                />
            </motion.button>

            <h3 className='mb-1.5 truncate pr-6 text-[14px] font-semibold tracking-tight text-zinc-900 dark:text-white'>{project.name}</h3>
            <p className='line-clamp-2 min-h-[2.5em] text-[12.5px] leading-snug text-zinc-500'>{project.description || "No Description"}</p>

            <div className='mt-4 flex items-center justify-end border-t border-black/[0.05] pt-3 dark:border-white/[0.06]' onClick={(e)=>e.stopPropagation()}>
                {confirmDelete ? (
                    <motion.div
                        initial={{
                            opacity: 0,
                        }}
                        animate={{
                            opacity: 1,
                        }}
                        exit={{
                            opacity: 0,
                        }}

                        className="flex items-center gap-2"

                    >
                        <button
                            
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-md px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-300"


                        >Cancel</button>
                        <button
                        disabled={loadingDelete}
                            onClick={handleDelete}
                            className="rounded-md bg-red-500/10 px-2 py-1 text-[11px] font-medium text-red-500 hover:bg-red-500/20 dark:text-red-400 disabled:cursor-wait disabled:opacity-50"
                        >{loadingDelete ? "Deleting…" : "Delete project"}</button>

                    </motion.div>
                ) : (
                    <button
                        aria-label="Delete project"
                        onClick={() => setConfirmDelete(true)}
                        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-zinc-400 transition-opacity hover:text-red-500 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 dark:text-zinc-500 dark:hover:text-red-400"
                    >
                        <Trash2 size={13}/>
                    </button>
                )}
            </div>

        </motion.div>
    )
}

export default ProjectCard
