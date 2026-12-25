import InlineText from './InlineText'

// Shows the simple Markdown used in PROJECT.md. Text goes through React, so HTML in it is never run.
const HEADINGS = {
    1: { Tag: "h1", className: "text-2xl font-bold text-white" },
    2: { Tag: "h2", className: "mt-8 border-b border-white/10 pb-2 text-lg font-semibold text-white" },
    3: { Tag: "h3", className: "mt-5 text-[15px] font-semibold text-zinc-100" },
}

function Markdown({ text }) {
    return (
        <article className='mx-auto w-full max-w-2xl space-y-2 break-words p-6 text-[14px] leading-relaxed text-zinc-300'>
            {text.split("\n").map((line, index) => {
                const heading = /^(#{1,3}) (.+)$/.exec(line)
                if (heading) {
                    const { Tag, className } = HEADINGS[heading[1].length]
                    return <Tag key={index} className={className}><InlineText text={heading[2]} /></Tag>
                }
                const item = /^(\s*)(-|\d+\.) (.+)$/.exec(line)
                if (item) return (
                    <div key={index} className='flex gap-2.5' style={{ paddingLeft: item[1].length * 10 }}>
                        <span className='shrink-0 text-zinc-500'>{item[2] === "-" ? "•" : item[2]}</span>
                        <span className='min-w-0'><InlineText text={item[3]} /></span>
                    </div>
                )
                return line.trim() ? <p key={index}><InlineText text={line} /></p> : null
            })}
        </article>
    )
}

export default Markdown
