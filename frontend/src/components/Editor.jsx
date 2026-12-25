import { useState } from 'react'
import { BookOpen, Check, Code2, Loader2, Pencil, Save, X } from 'lucide-react'
import MonacoEditor from '@monaco-editor/react'
import { getFileIcon } from '../utils/customizeIcon'
import { languageOf } from '../utils/language'
import Markdown from './Markdown'

const isDirty = (tab) => tab.draft !== undefined

function Editor({ openTabs, activeTab, saving, onSelect, onClose, onChange, onSave }) {
  // Markdown files open as a readable page first.
  const [editMarkdown, setEditMarkdown] = useState(false)
  if (!activeTab) return (
    <div className='flex flex-1 flex-col items-center justify-center gap-3 bg-[#0a0a0c] text-zinc-600'>
      <div className='flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02]'>
        <Code2 size={22} className="text-zinc-700" />
      </div>
      <div className='flex flex-col items-center gap-1'>
        <span className='text-sm font-medium text-zinc-400'>No File Open</span>
        <span className='text-xs text-zinc-500'>Select a file from Explorer to start editing</span>
      </div>
    </div>
  )

  const dirty = isDirty(activeTab)
  const markdown = /\.md$/i.test(activeTab.name)
  const content = activeTab.draft ?? activeTab.content ?? ""

  return (
    <div className='flex min-w-0 flex-1 flex-col bg-[#0a0a0c]'>
      <div className='flex h-10 shrink-0 items-center overflow-x-auto border-b border-white/[0.06] bg-[#111113]/90 [scrollbar-width:none]'>
        {openTabs.map((tab) => {
          const active = activeTab._id === tab._id
          const { icon: Icon, color } = getFileIcon(tab.name)
          return (
            <div
              key={tab._id}
              ref={active ? (element) => element?.scrollIntoView({ block: "nearest", inline: "nearest" }) : undefined}
              className={`group relative flex h-full shrink-0 items-center gap-1 whitespace-nowrap border-r border-white/[0.05] pr-2 transition-colors ${active ? "bg-[#0a0a0c] text-white" : "text-zinc-500 hover:bg-white/[0.02] hover:text-zinc-300"}`}
            >
              <button onClick={() => onSelect(tab)} className='flex h-full items-center gap-2 pl-3.5 pr-1'>
                <Icon size={14} className={color} />
                <span className='text-[13px]'>{tab.name}</span>
                {isDirty(tab) && <span className='h-1.5 w-1.5 rounded-full bg-amber-400' title="Unsaved changes" />}
              </button>
              <button
                className="rounded p-0.5 text-zinc-500 hover:bg-white/10 hover:text-white"
                aria-label={`Close ${tab.name}`}
                onClick={() => onClose(tab)}
              >
                <X size={13} />
              </button>
              {active && <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 to-violet-400" />}
            </div>
          )
        })}
      </div>

      <div className='flex h-10 shrink-0 items-center border-b border-white/[0.06] px-3'>
        <button
          onClick={onSave}
          disabled={saving || !dirty}
          title="Save (Ctrl+S)"
          className="flex items-center gap-2 rounded-lg bg-gradient-to-b from-sky-500 to-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:from-sky-400 hover:to-sky-500 disabled:cursor-default disabled:opacity-40"
        >
          {saving ? <><Loader2 size={13} className="animate-spin" />Saving</>
            : dirty ? <><Save size={13} />Save</>
              : <><Check size={13} />Saved</>}
        </button>
        {markdown && (
          <button onClick={() => setEditMarkdown((edit) => !edit)} className='ml-2 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10'>
            {editMarkdown ? <><BookOpen size={13} />Read</> : <><Pencil size={13} />Edit</>}
          </button>
        )}
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto'>
        {/* One model per path keeps each file's undo history when switching tabs. */}
        {markdown && !editMarkdown ? <Markdown text={content} /> : <MonacoEditor
          height="100%"
          theme="vs-dark"
          path={`${activeTab._id}/${activeTab.name}`}
          language={languageOf(activeTab.name)}
          value={content}
          onChange={(value) => onChange(activeTab._id, value ?? "")}
          options={{
            fontSize: 14,
            automaticLayout: true,
            minimap: { enabled: false },
            wordWrap: "on",
            scrollBeyondLastLine: false,
            padding: { top: 12 },
          }}
        />}
      </div>
    </div>
  )
}

export default Editor
