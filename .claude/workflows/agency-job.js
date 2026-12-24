export const meta = {
  name: 'agency-job',
  description: 'Draftroom job: specialists draft, Judge, Design Critic or QA Engineer grades (pass 8.0, one revision), returns scores',
  whenToUse: 'A job with several agents or handoffs. args: {folder, title, brief, agents: [slugs]}',
  phases: [{ title: 'Draft' }, { title: 'Grade' }, { title: 'Revise' }],
}

const STUDIO = ['brand-reverse-engineer', 'web-designer', 'image-maker', 'case-study-builder']
const DEV = ['shopify-developer', 'wordpress-developer', 'web-developer', 'framer-developer', 'webflow-developer']
const GRADERS = ['judge', 'design-critic', 'qa-engineer']
const HOLD = []   // slugs of agents that are On hold in core/agency/roster.json
const SCORE = {
  type: 'object',
  properties: { score: { type: 'number' }, pass: { type: 'boolean' }, fixes: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } },
  required: ['score', 'pass', 'fixes', 'summary'],
}
const a = args || {}
if (!a.folder || !a.brief || !Array.isArray(a.agents) || !a.agents.length) throw new Error('args need folder, brief and agents')
const agents = a.agents.filter(s => !HOLD.includes(s) && !GRADERS.includes(s))
if (agents.length < a.agents.length) log('Skipped On hold or grader slugs: ' + a.agents.filter(s => !agents.includes(s)).join(', '))
const dir = 'workspace/deliverables/' + a.folder

const draftPrompt = (slug, extra) => `Draftroom job "${a.title || a.folder}". Brief from the owner:\n${a.brief}\n\n` +
  `Job folder: ${dir}. Write your work there as files or folders whose names start with "${slug}-". ` +
  `Read any files already in the folder that other agents wrote and build on them. Drafts only.` +
  (extra ? `\n\nGrader fixes to apply now (one revision round):\n${extra}` : '') +
  `\n\nReply with one line per file you wrote.`
const gradePrompt = slug => `Grade the work of ${slug} in ${dir} (files and folders starting "${slug}-") against ` +
  `core/agency/agents/${slug}/rubric.md. Pass mark 8.0. Write score-${slug}.json and review-${slug}.md ` +
  `in the job folder as your output contract says, and return the same score, pass, fixes and a one-line summary.`
const grader = slug => STUDIO.includes(slug) ? 'design-critic' : DEV.includes(slug) ? 'qa-engineer' : 'judge'

// Agents run in the order given, so later ones can use earlier work (strategy before copy, copy before social).
const results = {}
for (const slug of agents) {
  phase('Draft')
  const draft = await agent(draftPrompt(slug), { label: `draft:${slug}`, phase: 'Draft', agentType: slug })
  if (!draft) { results[slug] = { score: null, pass: false, summary: 'the draft failed, nothing to grade' }; log(`${slug}: draft failed`); continue }
  let g = await agent(gradePrompt(slug), { label: `grade:${slug}`, phase: 'Grade', agentType: grader(slug), schema: SCORE })
  if (g && g.score < 8) {
    await agent(draftPrompt(slug, g.fixes.map(f => '- ' + f).join('\n')), { label: `revise:${slug}`, phase: 'Revise', agentType: slug })
    const again = await agent(gradePrompt(slug), { label: `regrade:${slug}`, phase: 'Revise', agentType: grader(slug), schema: SCORE })
    g = again || { ...g, summary: 'The revision was not graded; this is the first grade. ' + g.summary }
  }
  results[slug] = g ? { score: g.score, pass: g.score >= 8, summary: g.summary, fixes: g.fixes } : { score: null, pass: false, summary: 'grading failed' }
  log(`${slug}: ${results[slug].score}`)
}
// one agent without a grade: the job has no score, so unchecked work never looks approved
const failed = Object.keys(results).filter(s => typeof results[s].score !== 'number')
return { folder: a.folder, scores: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.score])), score: failed.length ? null : Math.min(...Object.values(results).map(r => r.score)), failed, results }
