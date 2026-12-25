import { useEffect, useState } from 'react'
import { buildPreview, messagePage } from '../utils/buildPreview'

function Preview({ tree }) {
  const [srcDoc, setSrcDoc] = useState("")

  useEffect(() => {
    let current = true
    buildPreview(tree)
      .catch((error) => messagePage("Can't preview this project", error.message))
      .then((html) => current && setSrcDoc(html))
    return () => { current = false }
  }, [tree])


  return (
    <div className='flex h-full w-full flex-col bg-white'>
      <div className='flex h-10 shrink-0 items-center justify-between bg-[#111113] px-4'>
        <div className='flex items-center gap-2'>
          <div className='h-2 w-2 rounded-full bg-emerald-400' />
          <span className='text-xs text-zinc-300'>Preview</span>
        </div>
      </div>

      <div className='min-h-0 flex-1 bg-white'>
        {/* Every version gets a new iframe. Changing the content of one that is still loading can
            leave it blank. */}
        {/* Never add allow-same-origin: project code could then act as the logged-in user. */}
        {srcDoc && (
          <iframe
            key={srcDoc}
            title="Project Preview"
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-forms allow-modals"
            className="h-full w-full border-0"

          />
        )}
      </div>


    </div>
  )
}

export default Preview
