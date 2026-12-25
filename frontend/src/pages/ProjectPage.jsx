import { useCallback, useEffect, useRef, useState } from 'react'
import TopBar from '../components/TopBar'
import ActivityBar from '../components/ActivityBar'
import { AnimatePresence, motion } from 'motion/react'
import Explorer from '../components/Explorer'
import { Link, useParams } from 'react-router-dom'
import { getProjectById } from '../features/project'
import { useDispatch } from 'react-redux'
import { setCurrentProject } from '../redux/projectSlice'
import { getTree, updateFile } from '../features/file'
import { Bot, Code2, Eye, Files, Maximize2, Minimize2, TerminalSquare } from 'lucide-react'
import Preview from '../components/Preview'
import Editor from '../components/Editor'
import BottomPanel from '../components/BottomPanel'
import AiChat from '../components/AiChat'
import ShareModal from '../components/ShareModal'

// Without a terminal service (as on the live site) the terminal is hidden.
const terminalEnabled = Boolean(import.meta.env.VITE_TERMINAL_SERVICE_URL)

// The tree holds folders inside folders; tabs only need the files.
const filesIn = (nodes) => nodes.flatMap((node) => node.type === "file" ? [node] : filesIn(node.children || []))

function ProjectPage() {
  const { id } = useParams()
  const [showExplorer, setShowExplorer] = useState(true)
  const [showAiChat, setShowAiChat] = useState(true)
  const [showPreview, setShowPreview] = useState(false)
  const [isPreviewFullScreen, setIsPreviewFullScreen] = useState(false)
  const [tree, setTree] = useState([])
  const [status, setStatus] = useState("loading")
  const [mobilePane, setMobilePane] = useState("explorer")
  // Unsaved text lives in tab.draft, so it survives switching tabs and opening the preview.
  const [openTabs, setOpenTabs] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [showBottomPanel, setShowBottomPanel] = useState(true)
  const latestLoad = useRef(0)
  const dispatch = useDispatch()
  const activeTab = openTabs.find((tab) => tab._id === activeId) || null
  const hasDrafts = openTabs.some((tab) => tab.draft !== undefined)

  const loadTree = useCallback(async () => {
    const load = ++latestLoad.current
    const data = await getTree(id)
    // The AI can trigger several reloads at once; only the newest answer counts.
    if (!data || load !== latestLoad.current) return data
    setTree(data)
    const files = new Map(filesIn(data).map((file) => [file._id, file]))
    setOpenTabs((tabs) => tabs
      .filter((tab) => files.has(tab._id))
      .map((tab) => ({ ...files.get(tab._id), draft: tab.draft })))
    return data
  }, [id])

  useEffect(() => {
    let current = true
    getProjectById(id).then((project) => {
      if (!current) return
      dispatch(setCurrentProject(project))
      setStatus(project ? "ready" : "missing")
    })
    loadTree()
    return () => {
      current = false
      dispatch(setCurrentProject(null))
    }
  }, [id, dispatch, loadTree])

  useEffect(() => {
    if (!hasDrafts) return
    const warn = (event) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasDrafts])

  const openFile = (file) => {
    setOpenTabs((tabs) => tabs.some((tab) => tab._id === file._id) ? tabs : [...tabs, file])
    setActiveId(file._id)
    setShowPreview(false)
    setMobilePane("editor")
  }

  const closeTab = (tab) => {
    if (tab.draft !== undefined && !window.confirm(`Close "${tab.name}" without saving?`)) return
    const rest = openTabs.filter((other) => other._id !== tab._id)
    setOpenTabs(rest)
    if (activeId === tab._id) setActiveId(rest.at(-1)?._id ?? null)
  }

  const editFile = (fileId, text) => {
    setOpenTabs((tabs) => tabs.map((tab) => tab._id === fileId
      ? { ...tab, draft: text === (tab.content ?? "") ? undefined : text }
      : tab))
  }

  const saveFile = async () => {
    if (!activeTab || activeTab.draft === undefined || saving) return
    const { _id, draft } = activeTab
    setSaving(true)
    const saved = await updateFile({ id: _id, content: draft })
    setSaving(false)
    if (!saved) return
    // Anything typed while saving stays a draft.
    setOpenTabs((tabs) => tabs.map((tab) => tab._id === _id
      ? { ...tab, content: draft, draft: tab.draft === draft ? undefined : tab.draft }
      : tab))
    loadTree()
  }

  const onKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault()
      saveFile()
    }
  }

  if (status === "missing") return (
    <div className='flex h-screen flex-col items-center justify-center gap-4 bg-[#0a0a0c] text-zinc-300'>
      <p>This project doesn't exist or isn't yours.</p>
      <Link to="/" className='rounded-lg bg-white px-4 py-2 text-sm font-medium text-zinc-900'>Go to your projects</Link>
    </div>
  )

  return (
    <div onKeyDown={onKeyDown} className='relative flex h-screen flex-col overflow-hidden bg-[#0a0a0c]'>
      <div className='pointer-events-none absolute -top-40 left-1/3 h-96 w-96 rounded-full bg-sky-500/10 blur-[140px]' />
      <div className='pointer-events-none absolute -top-20 right-1/4 h-80 w-80 rounded-full bg-violet-500/10 blur-[140px]' />
      <TopBar
        showPreview={showPreview}
        setShowPreview={(setShowPreview)}
        onShare={() => setSharing(true)}
      />
      {sharing && <ShareModal projectId={id} tree={tree} hasDrafts={hasDrafts} onClose={() => setSharing(false)} />}

      <div className='flex flex-1  overflow-hidden'>
        <div className='hidden md:block'>
          <ActivityBar
            showAiChat={showAiChat}
            showExplorer={showExplorer}
            terminalEnabled={terminalEnabled}
            showTerminal={showBottomPanel}
            setShowAiChat={setShowAiChat}
            setShowExplorer={setShowExplorer}
            setShowTerminal={setShowBottomPanel}
          />
        </div>

        <div className={`${mobilePane === "explorer" ? "flex" : "hidden"
          } w-full md:flex md:w-auto`}>

          <AnimatePresence initial={false}>
            {showExplorer && (
              <Explorer
                projectId={id}
                tree={tree}
                openFile={openFile}
                reloadTree={loadTree}
              />
            )}
          </AnimatePresence>
        </div>


        <div className={`${mobilePane === "editor" ? "flex" : "hidden"
          } relative w-full min-w-0 flex-1 flex-col overflow-hidden border-x border-white/[0.05] md:flex`}
        >

          {/* Sits in the row below the tabs, so it never covers them. */}
          <div className={`pointer-events-none absolute right-2 z-40 flex items-center gap-1.5 sm:gap-2 ${showPreview ? "top-0.5" : "top-[42px]"}`}>
            {showPreview && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                type="button"
                onClick={() => setIsPreviewFullScreen((v) => !v)}
                title={isPreviewFullScreen ? "Exit fullscreen" : "Fullscreen preview"}
                className="pointer-events-auto flex items-center justify-center rounded-lg border border-white/10 bg-[#111113]/95 p-1.5 text-zinc-400 shadow-lg shadow-black/40 backdrop-blur hover:text-white sm:p-2"

              >
                {isPreviewFullScreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </motion.button>
            )}

            <div
              className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#111113]/95 p-1 shadow-lg shadow-black/40 backdrop-blur"
            >
              <button
                onClick={() => {
                  setShowPreview(false);
                  setIsPreviewFullScreen(false);
                }}
                className={`relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${!showPreview ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
              >
                {!showPreview && (
                  <motion.div
                    className="absolute inset-0 rounded-md bg-gradient-to-b from-zinc-700 to-zinc-800"
                    transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}

                  />
                )}

                <Code2 size={13} className="relative" />
                <span className='relative hidden sm:inline'>Editor</span>

              </button>
              <button
                onClick={() => setShowPreview(true)}
                className={`relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${showPreview ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
              >
                {showPreview && (
                  <motion.div
                    className="absolute inset-0 rounded-md bg-gradient-to-b from-zinc-700 to-zinc-800"
                    transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}

                  />
                )}

                <Eye size={13} className="relative" />
                <span className='relative hidden sm:inline'>Preview</span>


              </button>

            </div>

          </div>


          <div className='flex min-h-0 flex-1 overflow-hidden'>
            {showPreview ? (
              <Preview tree={tree} />
            ) :

              <Editor
                openTabs={openTabs}
                activeTab={activeTab}
                saving={saving}
                onSelect={(tab) => setActiveId(tab._id)}
                onClose={closeTab}
                onChange={editFile}
                onSave={saveFile}
              />}
          </div>


          <AnimatePresence>
            {showPreview && isPreviewFullScreen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="fixed inset-0 z-[100] bg-white"

              >

                <Preview tree={tree} />
                <motion.button
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  type="button"
                  onClick={() => setIsPreviewFullScreen(false)}
                  aria-label="Exit fullscreen"

                  className="absolute right-2 top-2 z-[110] flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111113]/95 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 shadow-lg shadow-black/40 backdrop-blur hover:text-white sm:right-4 sm:top-3 sm:px-3 sm:text-xs"

                >
                  <Minimize2 size={13} />
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>


          <AnimatePresence>
            {terminalEnabled && showBottomPanel && (
              <div className='max-h-[45vh] md:max-h-none'>
                <BottomPanel
                  projectId={id}
                  onClose={() => setShowBottomPanel(false)}
                />
              </div>
            )}

          </AnimatePresence>

        </div>

        <div className={`${mobilePane === "chat" ? "flex" : "hidden"} w-full md:flex md:w-auto`}>
          <AnimatePresence initial={false}>
            {showAiChat && (
              <AiChat
                key={id}
                projectId={id}
                reloadTree={loadTree}
                onBuilt={() => {
                  setShowPreview(true)
                  setMobilePane("editor")
                }}
              />
            )}
          </AnimatePresence>
        </div>
      </div>


      <div className='flex items-center justify-around border-t border-white/[0.06] bg-[#0f0f12] py-2 md:hidden'>
        <button
          onClick={() => {
            setMobilePane("explorer")
            setShowExplorer(true)
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "explorer" ? "text-white" : "text-zinc-500"
            }`}

        >
          <Files size={18}/>
          Files
        </button>

        <button  onClick={() => {
            setMobilePane("editor")
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "editor" ? "text-white" : "text-zinc-500"
            }`}
>
          <Code2 size={18}/>
          Editor
        </button>

        <button
         onClick={() => {
            setMobilePane("chat")
            setShowAiChat(true)
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${mobilePane === "chat" ? "text-white" : "text-zinc-500"
            }`}

        >
          <Bot size={18}/>
          AI Chat

        </button>

        {terminalEnabled && <button
         onClick={() => {
            setShowBottomPanel(v=>!v)
          }}
          className={`flex flex-col items-center gap-1 px-4 py-1 text-[11px] font-medium transition-colors ${showBottomPanel? "text-white" : "text-zinc-500"
            }`}

        >
         <TerminalSquare size={18}/>
         Terminal
        </button>}
      </div>

    </div>
  )
}

export default ProjectPage
