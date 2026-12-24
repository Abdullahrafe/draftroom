# Knowledge base

Empty on purpose. Put your own findings in `entries/<topic>.jsonl`, one tactic per line:

```json
{"id":"copywriter-001","discipline":"Copywriter","tactic":"...","how":"...","grade":"OPINION","evidence":"...","sources":[{"url":"https://example.com"}],"agent":["Copywriter"],"verified":false,"checked":"2026-12-24","applies_when":"...","fails_when":"..."}
```

Grades: `PROVEN` (with numbers), `CASE`, `OPINION`. Check your files with `node tools/kb-check.mjs`.
Entry files stay on your PC: git ignores them.
