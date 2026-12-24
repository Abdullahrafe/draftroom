# Draftroom

> **New here? Start with the guide.** Download this project, then double-click **`START-HERE.html`** in its folder.
> It shows every step with pictures.

A small agency of AI agents that runs on your own PC. You write a brief on a local web page, the agents draft the
work, a grader scores it, and it waits in a review tray. Nothing is sent or posted: you do that.

Draftroom runs [Claude Code](https://code.claude.com/docs) on your computer, with your own sign-in. It is an
independent project. It is not made, endorsed or supported by Anthropic.

## What is in it

- **Marketing:** strategy, client hunting, outreach drafts, social posts, copy, SEO/GEO, ads, email.
- **Design:** brand study, web design, images, case studies (Figma optional).
- **Development:** Shopify, WordPress, Framer, Webflow and custom sites, built and checked locally.
- **Graders:** Judge, Design Critic and QA Engineer. Work below 8.0 out of 10 goes back once.
- A live office page, a review tray, a clients page and an optional Telegram bot.
- Edit, copy and open drafts; keep approved ones as your style example; tell every agent about your business once.
- Briefs that repeat every week, client replies checked against the brief, price proposals after a call.

## You need

- Windows 10 or 11 (this first version opens Windows terminal windows)
- [Node.js](https://nodejs.org) 22.9 or newer
- [Claude Code](https://code.claude.com/docs/en/setup), installed and signed in (`claude` works in a terminal)

## Start

```powershell
git clone https://github.com/Abdullahrafe/draftroom.git
cd draftroom
npm install
npm run shortcut
```

`npm run shortcut` puts a **Draftroom** icon on your desktop. Double-click it: the office starts in the background and
opens (in its own window if your default browser is Chrome, Edge or Brave). `npm start` does the same in a terminal, and `npm run stop` stops it. The office shows a
[getting started guide](web/guide.html) the first time.

Click **Open desk** (with `npm start`, first open <http://127.0.0.1:8780>). A terminal window starts Claude Code in this folder. The first
time, it asks whether you trust the folder (this turns on the safety hooks) and asks permission for the office's
commands. Then write in the chat.

**New project** opens a separate window for that project.

A job with several agents runs as a saved Claude Code workflow. Where your plan or settings do not offer workflows,
the Agency Head runs the same steps one agent at a time.

## Make it yours

Edit `office.config.json`:

| Setting | What it does |
|---|---|
| `studio`, `about` | Your studio's name and one line about it. Agents use both. |
| `blockedFolders` | Full paths that nothing may open or search, with forward slashes: `["C:/Private"]`. |
| `protectedFolders` | Full paths that agents may never write to. |
| `figmaConnectorIds` | Only if your Figma connector has an ID instead of the plugin name. |
| `country` | Two-letter code, for example `DE`. The lead search then keeps remote contracts open to it. |
| `ffmpeg`, `python` | Commands or full paths, for the video features. |
| `chrome` | Full path to Chrome if it is not in the usual place. The Teacher takes website pictures with it. |

A broken file or a setting name that is not in this table stops the agents and their file and terminal tools until
you fix it, so a typo cannot switch a blocked folder off.

Press **Restart** on the office page afterwards. Agents are described in `core/agency/`; starting or restarting
builds them into `.claude/agents/`.

`research/kb/` is an empty knowledge base. Add your own findings and the agents will cite them
(see `research/kb/README.md`).

## Usage and cost

Every agent run uses your own Claude plan or API credit. A job with several agents and grading can use a lot. You can
set a smaller model and effort per agent on the office page.

## Optional features

Copy `.env.example` to `.env` and fill in only what you want. `.env` is never committed.

### Notion: leads board and to-do list

Set `NOTION_TOKEN` (the API token of an internal connection), `NOTION_LEADS_DB` and `NOTION_TASKS_DB` (data source
IDs), and add the connection to both databases. The field names must match exactly.

**Tasks:** `Task` (title), `Owner` (select: `Claude`, `Me`), `Status` (status: `To do`, `Doing`, `Blocked`, `Done`, `On hold`),
`Needs my review` (checkbox), `Done on` (date), `Due` (date), `Agent` (text), `Output` (URL), `Notes` (text).

**Leads:** `Lead` (title), `Stage` (status: `New`, `Contacted`, `Call booked`, `Proposal sent`, `Won`, `Lost`),
`Company` (text), `Source` (select), `Link` (URL), `Need` (multi-select: `Website`, `Product`, `Motion`, `Design`),
`Deal value` (number), `Email` (email), `Notes` (text), `Next step` (text), `Next step date` (date).

### Telegram: brief from your phone

Make a bot with @BotFather and set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_ID` (your numeric user ID). The desktop
icon then starts the bot hidden (log in `data/phone-bot.log`); `npm run telegram` runs it in a terminal. It answers
only that ID, and once a day says what waits for you.

### Figma: design agents

Add a Figma connector to Claude Code. Without it the design agents deliver written specs and HTML mock-ups.

### Video: dropped videos and the Teacher

[ffmpeg](https://ffmpeg.org) on your PATH. The Teacher also uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) and, for
videos without captions, Python with `faster-whisper`. Follow the terms of the sites you study from.

## Safety

- A guard hook checks every tool call: agents cannot send, publish, deploy, read `.env` or write outside
  `workspace/`.
- The guard reads command text. It is a guard rail, **not a sandbox**. Review permission prompts.
- The server listens on `127.0.0.1` only.
- Draftroom never reads, stores or forwards your Claude sign-in. Do not use it to let other people use your
  subscription.
- Your work and data are in `data/` and `workspace/`, lessons in `core/agency/agents/` and your notes in
  `research/kb/`; git ignores those. Settings you change (`office.config.json`, model choices, approved playbook
  changes) are in tracked files.

## Back up and update

`npm run backup` puts your work, lessons and settings into one zip in this folder, without `.env`. To update, run
`git pull` (with `git stash` before and `git stash pop` after, if it refuses). With a ZIP download, unzip into a new
folder and follow "Update and back up" in the [guide](web/guide.html): unzipping over the old folder resets your
settings.

## Check

```powershell
npm run check
```

## Licence

MIT, see [LICENSE](LICENSE). The developer guides in `core/agency/dev-skills/` come from other projects and keep
their own licences, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
