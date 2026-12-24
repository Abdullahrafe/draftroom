export const meta = {
  name: 'weekly-update',
  description: 'Sunday: each active agent with new lessons proposes a playbook change; exam before/after; proposals wait for the owner in the office page',
  whenToUse: 'Every Sunday. args: {date: "YYYY-MM-DD"}',
  phases: [{ title: 'New lessons' }, { title: 'Propose' }, { title: 'Exam' }],
}

const ACTIVE = ['strategy', 'client-hunter', 'cold-outreacher', 'social-outreacher', 'social-media-manager', 'copywriter', 'seo-geo', 'ads', 'email',
  'brand-reverse-engineer', 'web-designer', 'image-maker', 'case-study-builder', 'teacher',
  'shopify-developer', 'wordpress-developer', 'web-developer', 'framer-developer', 'webflow-developer']
const STUDIO = ['brand-reverse-engineer', 'web-designer', 'image-maker', 'case-study-builder']
const DEV = ['shopify-developer', 'wordpress-developer', 'web-developer', 'framer-developer', 'webflow-developer']
const date = (args && args.date) || 'undated'
const only = args && Array.isArray(args.only) ? args.only : null          // e.g. ['strategy'] for a test run
const allowTest = Boolean(args && args.allowTest)                      // also use lessons marked as test lessons
const ROOT = '.'
const UPD = ROOT + '\\workspace\\updates'
const PROPOSAL = {
  type: 'object',
  properties: { changed: { type: 'boolean' }, summary: { type: 'string' }, file: { type: 'string' } },
  required: ['changed', 'summary'],
}
const EXAM = { type: 'object', properties: { before: { type: 'number' }, after: { type: 'number' } }, required: ['before', 'after'] }

// Only agents with lessons newer than their last proposal; one small agent reads the list, because a workflow cannot read files.
const found = only ? null : await agent(`Run exactly this command with the Bash tool and return the agents it prints, unchanged. Do nothing else.
node tools/new-lessons.mjs`, { label: 'new lessons', phase: 'New lessons', effort: 'low', schema: { type: 'object', properties: { agents: { type: 'array', items: { type: 'object', properties: { slug: { type: 'string' }, since: { type: 'string' } }, required: ['slug', 'since'] } } }, required: ['agents'] } })
if (!only && !found) throw new Error('The list of new lessons could not be read, so nothing was started. Run the workflow again.')
const since = Object.fromEntries((found ? found.agents : []).map(a => [a.slug, a.since]))
const due = ACTIVE.filter(s => only ? only.includes(s) : s in since)

const out = await pipeline(due,
  slug => agent(`Weekly playbook review for Draftroom agent "${slug}".
Read ${ROOT}\\core\\agency\\agents\\${slug}\\lessons.md and playbook.md. ${since[slug] ? `Use only lessons dated ${since[slug]} or later; the older ones were already used. ` : ''}If there are no such lessons from the owner's reviews${allowTest ? ' (lessons marked as test lessons count too, for this test run)' : ''}, return changed=false.
Otherwise write ONE proposed new playbook to ${UPD}\\${slug}-playbook-proposed-${date}.md: the current playbook with the smallest change that applies the lessons. Do not touch playbook.md itself.
Return changed, a one-line summary of the change, and file = "${slug}-playbook-proposed-${date}.md".`,
    { label: `propose:${slug}`, phase: 'Propose', schema: PROPOSAL }),
  (p, slug) => !p || !p.changed ? null : agent(`Exam for "${slug}": take 3 briefs from ${ROOT}\\core\\agency\\agents\\${slug}\\exam.md (the first 3).
For each brief, write a short answer twice: once following playbook.md, once following ${UPD}\\${p.file}. Grade every answer with ${ROOT}\\core\\agency\\agents\\${slug}\\rubric.md the way the ${STUDIO.includes(slug) ? 'Design Critic' : DEV.includes(slug) ? 'QA Engineer' : 'Judge'} would (strict, pass 8.0).
Then write ${UPD}\\${slug}-${date}.json as {"slug":"${slug}","status":"${'pending'}","summary":${JSON.stringify((allowTest ? "TEST: " : "") + p.summary)},"playbook":"${p.file}","exam_before":<avg>,"exam_after":<avg>} with averages to one decimal.
If the new average is lower than the old, set "status":"rejected" instead. Return the two averages.`,
    { label: `exam:${slug}`, phase: 'Exam', schema: EXAM }).then(e => ({ slug, summary: p.summary, ...e })),
)
const done = out.filter(Boolean)
log(`${done.length} proposals; ${due.length} of ${ACTIVE.length} agents had new lessons`)
return done
