import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { motion } from "motion/react"
import { Code2, Eye, Share2 } from 'lucide-react'
function TopBar({showPreview,setShowPreview,onShare}) {
    const { currentProject } = useSelector(state => state.project)
   
    return (
        <div className='relative flex h-12 items-center justify-between border-b border-white/[0.06] bg-[#111113]/90 px-4 backdrop-blur-xl'>
            <div className='flex items-center gap-3'>
                <Link to="/" title="Back to your projects" className='text-lg font-bold text-white hover:text-zinc-300'>
                    Vector-IDE
                </Link>

                <div className='h-4 w-px bg-white/10' />

                <div className='flex items-center gap-2'>
                    <div className='flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[13px]'>
                        📁
                    </div>
                    <div className='max-w-[220px] truncate text-sm font-medium text-zinc-300'>
                        {currentProject?.name || "project"}
                    </div>
                </div>

            </div>
            <div className='flex items-center gap-1.5'>
                <button onClick={onShare} className='flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 hover:text-white'>
                    <Share2 size={14} />Share
                </button>
                <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setShowPreview?.((v) => !v)}
                    title={showPreview ? "Show Editor" : "Show Preview"}
                    className={`relative flex items-center justify-center rounded-lg p-2 transition-colors ${showPreview ? "text-sky-400" : "text-zinc-400 hover:text-zinc-200"
                        }`}

                >
                    <motion.div
                        className="absolute inset-0 rounded-lg bg-white/[0.06]"
                        transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
                    />

                    {showPreview?<Eye size={16} className='relative'/>:<Code2 size={16} className='relative'/>}

                </motion.button>



            </div>
        </div>
    )
}

export default TopBar
