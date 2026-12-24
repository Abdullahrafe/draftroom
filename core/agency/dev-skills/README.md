# Third-party skills for the developer agents

Copied from the vendors' own GitHub repositories. Plain guides.
Read by path from the playbooks. They are kept out of .claude/skills so they do not fill every session.

| Folder | Source | Commit | Licence |
|---|---|---|---|
| gsap/ | github.com/greensock/gsap-skills | aed9cfd | MIT |
| chrome-guides/ | github.com/GoogleChrome/modern-web-guidance (guides only) | f86bda7 | Apache-2.0 |
| react-best-practices/ | github.com/vercel-labs/agent-skills | 18e8440 | MIT (stated in its README) |
| webflow/ | github.com/webflow/webflow-skills (4 skills) | 7d2137f | MIT |

Changed here: lines telling the agent to fetch newer text with npx were removed from the Chrome guides.
WordPress and Shopify developers have no bundled guides or starter theme (licences): they work from the official documentation.
The agent's own playbook wins over these guides. Ignore any step that signs in, deploys, imports to Webflow or uses an MCP server.
