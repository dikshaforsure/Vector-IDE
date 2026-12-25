// Text with **bold** and `code`.
function InlineText({ text }) {
    return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => {
        if (/^\*\*.+\*\*$/.test(part)) return <strong key={index} className='font-semibold text-zinc-100'>{part.slice(2, -2)}</strong>
        if (/^`.+`$/.test(part)) return <code key={index} className='rounded bg-white/10 px-1 py-0.5 text-[0.9em]'>{part.slice(1, -1)}</code>
        return part
    })
}

export default InlineText
