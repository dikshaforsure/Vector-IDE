import Overview from "../models/overview.model.js"
import Plan from "../models/plan.model.js"
import Viva from "../models/viva.model.js"
import { hideSecrets } from "../../../shared/security/secrets.js"
import { listFiles, projectFiles } from "./fetchFileAPIs.js"

const NAME="PROJECT.md"
const NOTES="## My notes"
const MAX_HISTORY=60

// Keeps every value on one line, so no text can start a heading or fake another section.
const line=(value)=>hideSecrets(value).replace(/\s+/g," ").trim()
const list=(items)=>(items || []).map((item)=>`- ${line(item)}`)
const section=(title,rows)=>rows.length?[`## ${title}`,"",...rows,""]:[]
const day=(date)=>new Date(date).toISOString().slice(0,10)
const plural=(count,word)=>`${count} ${word}${count===1?"":"s"}`

// Changes made together by one author become one line of the history.
const historyRows=(changes)=>{
    const rows=[]
    for(const change of [...changes].reverse()){
        if(change.undone) continue
        const last=rows.at(-1)
        const same=last && last.actor===change.actor && day(last.date)===day(change.createdAt)
            && (change.actor==="student" || last.batch===change.batch)
        const row=same?last:{actor:change.actor,batch:change.batch,date:change.createdAt,files:new Map(),added:0,removed:0}
        if(!same) rows.push(row)
        row.files.set(change.name,change.action)
        row.added+=change.linesAdded
        row.removed+=change.linesRemoved
    }
    return rows.slice(-MAX_HISTORY).map(({actor,date,files,added,removed},index)=>{
        const names=[...files].slice(0,8).map(([name,action])=>`${action} ${line(name)}`).join(", ")
        const more=files.size>8?` and ${files.size-8} more`:""
        return `${index+1}. ${day(date)}, ${actor==="ai"?"AI":"Student"}: ${names}${more} (+${added} −${removed} lines)`
    })
}

const vivaRows=(viva)=>{
    const answered=(viva?.questions || []).filter((question)=>question.result)
    if(!answered.length) return []
    const understood=answered.filter((question)=>question.result==="understood").length
    return [
        `${day(viva.updatedAt)}: ${understood} of ${plural(viva.questions.length,"answer")} understood. Marked by AI, so treat it as a guide.`,"",
        ...answered.map((question)=>`- ${line(question.question)} (${question.result})`)
    ]
}

export const render=({projectName,overview,plans,changes,viva,notes})=>{
    const total=(actor)=>changes.filter((change)=>change.actor===actor && !change.undone).reduce((sum,change)=>sum+change.linesAdded,0)
    const decisions=plans.flatMap((plan)=>plan.decisions).flatMap((decision)=>[
        `### ${line(decision.question)}`,"",
        `- Options: ${decision.options.map((option)=>line(option.name)).join(", ")}`,
        `- Suggested by the AI: ${line(decision.suggested)}`,
        `- Chosen by the student: ${line(decision.chosen)}`,
        `- The student's reason: "${line(decision.reason)}"`,""
    ])
    return [
        `# ${line(projectName)}`,"",
        `Vector-IDE updates this file as the project grows. Write your own notes under "My notes" at the end; everything above it is replaced.`,"",
        ...section("What it does",overview?.purpose?[line(overview.purpose)]:[]),
        ...section("How it works",(overview?.howItWorks || []).map((step,index)=>`${index+1}. ${line(step)}`)),
        ...section("Plans",plans.flatMap((plan)=>[`- ${line(plan.summary)}`,...plan.features.map((feature)=>`  - ${line(feature)}`)])),
        ...section("Decisions",decisions),
        ...section("How it was built",changes.some((change)=>!change.undone)?[
            `Recorded by Vector-IDE. Lines added: ${total("student")} by the student, ${total("ai")} by the AI.`,"",
            ...historyRows(changes)
        ]:[]),
        ...section("Main files",(overview?.files || []).map((file)=>`- ${line(file.name)}: ${line(file.purpose)}`)),
        ...section("Limits",list(overview?.limits)),
        ...section("Try it yourself",list(overview?.tasks)),
        ...section("Practice viva",vivaRows(viva)),
        NOTES,"",
        notes
    ].join("\n")
}

// Everything the student wrote. A PROJECT.md from before this feature is kept whole.
export const notesFrom=(content="")=>{
    const at=content.indexOf(`\n${NOTES}\n`)
    return at===-1?content.trim():content.slice(at+NOTES.length+2).trim()
}

export const refreshDocument=async ({projectId,userId})=>{
    const files=projectFiles({projectId,userId,actor:"app"})
    const scope={projectId,userId}
    const [tree,changes,overview,plans,viva]=await Promise.all([
        files.tree(),files.changes(),
        Overview.findOne(scope).lean(),
        Plan.find({...scope,status:"approved"}).sort({approvedAt:1}).lean(),
        Viva.findOne({...scope,"questions.result":{$exists:true}}).sort({createdAt:-1}).lean()
    ])
    const root=tree[0]
    if(!root) return null
    const existing=listFiles(tree).find((file)=>file.path===NAME)
    const content=render({
        projectName:root.name,overview,plans,changes,viva,
        notes:notesFrom(existing?.content) || "Write anything you want to remember here."
    })
    if(!existing) await files.createFile({name:NAME,parentId:root._id,content})
    else if(existing.content!==content) await files.update({id:existing._id,content})
    return content
}
