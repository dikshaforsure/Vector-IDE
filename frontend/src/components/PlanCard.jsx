import { useId, useState } from 'react'
import { Check, ClipboardList, Hammer } from 'lucide-react'

function PlanCard({ plan, onBuild, busy }) {
    const [choices, setChoices] = useState(() => plan.decisions.map(() => ({ chosen: "", reason: "" })))
    const id = useId()
    const approved = plan.status === "approved"
    const complete = choices.every((choice) => choice.chosen && choice.reason.trim().length >= 3)
    const change = (index, value) => setChoices((all) => all.map((choice, at) => at === index ? { ...choice, ...value } : choice))

    return (
        <form
            onSubmit={(e) => { e.preventDefault(); if (complete && !busy) onBuild(plan._id, choices) }}
            className='space-y-4 rounded-xl border border-sky-400/25 bg-sky-400/[0.04] p-3.5 text-[13px] text-zinc-300'
        >
            <div>
                <h3 className='mb-1.5 flex items-center gap-2 font-semibold text-white'>
                    <ClipboardList size={14} className='text-sky-300' />{approved ? "Your plan" : "Check the plan"}
                </h3>
                <p className='leading-relaxed'>{plan.summary}</p>
            </div>
            <div>
                <h4 className='mb-1 text-xs font-semibold text-zinc-100'>Features</h4>
                <ul className='list-disc space-y-1 pl-4'>{plan.features.map((feature, index) => <li key={index}>{feature}</li>)}</ul>
            </div>
            <div>
                <h4 className='mb-1 text-xs font-semibold text-zinc-100'>Steps</h4>
                <ol className='list-decimal space-y-1 pl-4'>{plan.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
            </div>

            {plan.decisions.map((decision, index) => (
                <fieldset key={index} className='space-y-2 border-t border-white/10 pt-3'>
                    <legend className='float-left mb-2 w-full font-medium text-white'>{decision.question}</legend>
                    {approved ? (
                        <p className='clear-both'><Check size={13} className='mr-1 inline text-emerald-400' />{decision.chosen}: “{decision.reason}”</p>
                    ) : <>
                        {decision.options.map((option) => (
                            <label key={option.name} className='clear-both flex cursor-pointer gap-2.5 rounded-lg border border-white/10 p-2.5 hover:bg-white/[0.04] has-checked:border-sky-400/60 has-checked:bg-sky-400/10'>
                                <input
                                    type="radio" required name={`${id}-${index}`} className='mt-1 accent-sky-400'
                                    checked={choices[index].chosen === option.name}
                                    onChange={() => change(index, { chosen: option.name })}
                                />
                                <span>
                                    <span className='font-medium text-zinc-100'>{option.name}</span>
                                    {decision.suggested === option.name && <span className='ml-1.5 text-xs text-sky-300'>AI suggests</span>}
                                    <span className='block text-xs text-zinc-400'>{option.why}</span>
                                </span>
                            </label>
                        ))}
                        <label className='block text-xs text-zinc-300'>
                            Why did you pick this? Use your own words.
                            <input
                                required minLength={3} maxLength={300}
                                value={choices[index].reason}
                                onChange={(e) => change(index, { reason: e.target.value })}
                                className='mt-1 w-full rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-2 text-[13px] text-white outline-none focus:border-sky-400/60'
                            />
                        </label>
                    </>}
                </fieldset>
            ))}

            {!approved && <>
                <button
                    disabled={busy || !complete}
                    className='flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40'
                >
                    <Hammer size={14} />Build this
                </button>
                <p className='text-xs text-zinc-400'>Usually {plan.estimate.from}–{plan.estimate.to} credits. You pay only for what the AI uses. To change the plan, write a message.</p>
            </>}
        </form>
    )
}

export default PlanCard
