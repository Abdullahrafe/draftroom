export const meta = {
  name: 'teacher-study',
  description: 'The Teacher studies each item shared with the Telegram bot, one at a time, writes lessons for the right agents, and each lesson is tested on an exam brief. Runs on Sonnet.',
  whenToUse: 'Every day after tools/teacher-prep.mjs. args: {date: "YYYY-MM-DD", items: [{id, type, title}]} from its output',
  phases: [{ title: 'Study', model: 'sonnet' }, { title: 'Exam', model: 'sonnet' }],
}

const ROOT = '.'
const TARGETS = ['strategy', 'client-hunter', 'cold-outreacher', 'social-outreacher', 'social-media-manager', 'copywriter', 'seo-geo', 'ads', 'email', 'judge',
  'brand-reverse-engineer', 'web-designer', 'image-maker', 'case-study-builder', 'design-critic',
  'shopify-developer', 'wordpress-developer', 'web-developer', 'framer-developer', 'webflow-developer', 'qa-engineer']
const STUDIO = TARGETS.slice(10, 15), DEV = TARGETS.slice(15)
const a = args || {}
if (!a.date || !Array.isArray(a.items) || !a.items.length) throw new Error('args need date and items (from tools/teacher-prep.mjs)')
const items = a.items.filter(i => /^[\w-]+$/.test(i.id))

const STUDY = {
  type: 'object',
  properties: {
    studied_fully: { type: 'boolean' },
    summary: { type: 'string' },
    lessons: { type: 'array', items: { type: 'object', properties: { target: { type: 'string', enum: TARGETS }, title: { type: 'string' } }, required: ['target', 'title'] } },
  },
  required: ['studied_fully', 'summary', 'lessons'],
}
const EXAM = {
  type: 'object',
  properties: { file: { type: 'string' }, results: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, before: { type: 'number' }, after: { type: 'number' } }, required: ['id', 'title', 'before', 'after'] } } },
  required: ['file', 'results'],
}

// One at a time on purpose: each study reads the lessons the earlier ones wrote, so nothing is taught twice.
phase('Study')
const studied = []
for (const it of items) {
  const r = await agent(`Study job. Follow your playbook for ONE item: "${it.id}" (${it.type}).
Folder: ${ROOT}\\workspace\\lessons\\${it.id}\\ . Start with source.json. Study the whole item, research its claims, then write lesson.md and lessons.json in that folder.
Target slugs you may teach: ${TARGETS.join(', ')}.
Return studied_fully (false if any part could not be read), a two-line summary, and the target and title of each lesson exactly as in lessons.json.`,
    { label: `study:${it.id}`, phase: 'Study', agentType: 'teacher', model: 'sonnet', schema: STUDY })
  if (r) studied.push({ id: it.id, ...r })
  log(r ? `${it.id}: ${r.lessons.length} lessons` : `${it.id}: study failed, it stays in the queue`)
}

// One exam per target agent, covering all of today's lessons for it.
const byTarget = {}
for (const s of studied) for (const l of s.lessons) (byTarget[l.target] ||= []).push({ id: s.id, title: l.title })
const exams = await parallel(Object.entries(byTarget).map(([slug, ls]) => () => agent(`Lesson test for the agent "${slug}". This is an exam, not a job; do not write a score or review file.
Read ${ROOT}\\core\\agency\\agents\\${slug}\\playbook.md, rubric.md and exam.md. The lessons are in ${ROOT}\\workspace\\lessons\\<id>\\lessons.json, entries with target "${slug}":
${ls.map(l => `- id ${l.id}: ${l.title}`).join('\n')}
For each lesson: pick the exam brief it fits best. Work out the answer that follows the playbook alone, then the answer that also follows the lesson, and score both with rubric.md, strictly. If the lesson makes no difference, give the same score twice. If it conflicts with the playbook, the kb or BRIEF.md, score the damage honestly.
Write ${ROOT}\\workspace\\lessons\\exam-${a.date}-${slug}.json as a JSON array of {"id", "title", "target": "${slug}", "before", "after", "note": one line on what changed or conflicts}, one decimal, titles copied exactly. Return the file path and the results.`,
  { label: `exam:${slug}`, phase: 'Exam', agentType: STUDIO.includes(slug) ? 'design-critic' : DEV.includes(slug) ? 'qa-engineer' : 'judge', model: 'sonnet', effort: 'medium', schema: EXAM })))

return { studied: studied.map(s => ({ id: s.id, full: s.studied_fully, lessons: s.lessons.length, summary: s.summary })), failed: items.filter(i => !studied.some(s => s.id === i.id)).map(i => i.id), exams: exams.filter(Boolean).map(e => e.results).flat() }
