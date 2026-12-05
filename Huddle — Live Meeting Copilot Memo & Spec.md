# Huddle — Live Meeting Copilot: Memo & Spec

Dec 4, 2026 · @brendan

## Memo

**Recommendation: build it as a mobile-first, in-person meeting copilot. The wedge is live missed-clarification detection, because no incumbent does it well.** "Huddle" is a working name.

**TL;DR.** You tap one big button and Huddle records. It shows a live transcript, builds an action-item list at the top as people talk, and flags things the group left vague (no owner, no date, an unclear "it"). Saying "what did we miss" pulls up those gaps on demand. Every meeting is saved with a TL;DR, a summary, its action items and its key ideas.

### Problem

- Action items die in meetings. Nobody writes them down, or they get written down without an owner or a deadline.
- Ambiguity costs more than forgetting. "Let's follow up on pricing" leaves open who does it, by when, and what "done" means. Usually nobody notices until the next meeting.
- Today's tools (Otter, Fireflies, Granola, Zoom AI Companion) summarize *after* the meeting. By then it's too late to ask the clarifying question.

### Solution

A copilot that works *during* the meeting, while the people who can answer are still in the room:

1. **One tap to record.** No setup, no calendar link, no bot joining a call.
2. **Live transcript** with speaker labels.
3. **Live action items** pinned at the top, each with an owner, a due date and a confidence level.
4. **Missed-clarification nudges.** For example: "Owner unclear: *send the deck*." or "No date on the vendor follow-up."
5. **Voice commands** ("what did we miss", "action item", "mark that") so you never have to touch the phone.
6. **Meeting library** with a TL;DR, summary, action items and key ideas for every meeting, all searchable.

### Why now

- Streaming speech-to-text now runs under 300 ms with speaker labels, at about $0.005–0.01 per minute.
- Fast LLMs can re-check a rolling transcript every 10–20 seconds cheaply.
- Incumbents are built around calls (Zoom, Meet bots). In-person meetings, field work, job sites and 1:1s are underserved, and a phone on the table fits them best.

### Wedge and positioning

|  | Huddle | Otter / Fireflies | Granola |
| --- | --- | --- | --- |
| Live action items | Yes, pinned | Partial | No (after the meeting) |
| Flags vague items live | **Yes, core feature** | No | No |
| Voice commands mid-meeting | Yes | No | No |
| Works in person, phone only | Yes, by design | Yes | Desktop-first |
| Post-meeting summary | Yes | Yes | Yes |

### Decision

Build the MVP in 6 weeks: iOS first (React Native / Expo, so Android follows cheaply) and a single speech-to-text vendor. Test it in your own meetings for 2 weeks before launch. The north-star metric is **action items completed per meeting**, not minutes recorded.

## Core user flow

&#91;embedded content: core user flow · live loop and post-meeting pass\]

While you record, the transcript feeds the LLM loop, which fills the action tray and the Missed chip. A gap asked aloud gets answered in the transcript and closes itself. Tapping stop triggers one full-quality pass that produces the saved meeting.

## Feature spec

There are six features. F1–F4 and F6 ship in the MVP; F5 ships with a core command set.

### F1 — One-tap recording

- A big circular button sits in the center of the home screen. Tap to start, tap again to stop (with a confirmation). Long-press pauses.
- Recording keeps going with the screen locked and the app in the background (iOS background audio mode, Android foreground service). A Live Activity / Dynamic Island shows the elapsed time.
- Audio is chunked and stored on the device as it records, so a crash or lost connection never loses a meeting. Chunks upload when a connection is available.
- Acceptance: under 500 ms from tap to first audio frame captured, and no data lost over a 2-hour session.

### F2 — Live transcript

- Words stream in under 1 s behind speech. Partial words show greyed out and turn solid once final.
- Speakers are labelled Speaker 1, 2, … and can be renamed with one tap ("Speaker 2 → Maya"). The rename applies backwards through the whole meeting.
- Auto-scrolls to the newest line. Scrolling up pauses auto-scroll and shows a "Jump to live" pill.
- Tapping any line bookmarks it as a key moment.

### F3 — Live action items

- A collapsible tray pinned to the top of the screen. It shows a count badge and the 3 newest items, and expands to show all of them.
- Each item has: **task**, **owner** (a speaker or "Unassigned"), **due** (a date or "None"), **source quote** (tap to jump to that point in the transcript), **confidence** (high / medium).
- The extractor runs every 15 s, or right away on a voice command. It merges duplicates instead of appending them ("send deck" and "get Maya the deck" become one item).
- Swipe right to confirm, left to dismiss, tap to edit. Items you confirm or edit are locked, so the model can never overwrite them.

### F4 — Missed-clarification engine (the wedge)

It flags gaps while the meeting is still going. The six gap types:

| Gap type | Trigger | Example nudge |
| --- | --- | --- |
| No owner | Task with no assignee | "Who's sending the revised quote?" |
| No deadline | Task with no date | "When is the vendor follow-up due?" |
| Vague reference | An unclear "it", "that", "the thing" tied to a task | "Which report: Q3 sales or the audit?" |
| Undefined done | Task with no clear finish line | "What counts as 'fixing onboarding'?" |
| Open question | A question asked and never answered | "Nobody answered: 'are we keeping the Tuesday slot?'" |
| Conflict | Two statements that contradict each other | "Launch is Friday (10:04) vs. next Monday (10:21)." |

- **Passive mode (default).** Nudges collect in a "Missed" chip next to the action tray, shown as an amber count. No pop-ups, no sounds. The meeting isn't interrupted.
- **On demand.** A voice command or tapping the chip opens a ranked list of the top 3 gaps, each phrased as a question you can read out loud.
- A gap closes itself when the transcript later answers it (an owner gets named, a date gets said).
- Precision matters more than recall: show a gap only when the model's confidence is at least 0.7, and never more than 3 new ones per 5 minutes. A noisy copilot gets turned off.

### F5 — Voice commands

The trigger phrases are listed in the next section. They're picked up from the transcript stream itself, so no separate wake-word engine is needed in the MVP. A short haptic and a toast confirm each command.

### F6 — Meeting library and post-meeting output

When a recording stops, a full-quality pass runs on the whole transcript (under 30 s for a 60-minute meeting) and produces:

- **Title** (auto-generated, editable) plus the date, length and attendees.
- **TL;DR**: 1–2 sentences.
- **Summary**: 3–7 bullets grouped by topic.
- **Action items**: the final list, with owner, due date and status checkboxes, plus any clarifications still unresolved.
- **Key ideas and decisions**: what was decided, plus ideas worth keeping.
- **Full transcript and audio**, synced so tapping a line plays that moment.

The library lists meetings newest first with full-text search across all transcripts. Filters: has open action items, owner, date. Export or share as Markdown, PDF, email, or a copy-paste block for Slack. A cross-meeting "My open items" view collects every unchecked item assigned to you.

## Voice commands

Every command starts with the prefix **"Huddle,"**, which keeps false triggers low in normal conversation. For the MVP, matching is fuzzy against the final transcript (edit distance ≤ 2). An on-device wake word comes in v2.

| Say | Does | MVP |
| --- | --- | --- |
| "Huddle, what did we miss?" | Opens the top 3 missed clarifications as questions to read out | Yes |
| "Huddle, action item: …" | Turns the next sentence into a locked action item | Yes |
| "Huddle, assign that to \[name\]" | Sets the owner of the most recent action item | Yes |
| "Huddle, due \[date\]" | Sets the due date of the most recent action item | Yes |
| "Huddle, mark that" | Bookmarks the last 30 s as a key moment | Yes |
| "Huddle, decision: …" | Logs a decision under Key ideas | Yes |
| "Huddle, recap" | Shows a 3-bullet recap of the meeting so far (for late joiners) | Yes |
| "Huddle, what's open?" | Lists items still missing an owner or a date | v2 |
| "Huddle, off the record" / "back on" | Pauses and resumes transcription; nothing is stored for the gap | v2 |
| "Huddle, stop" | Ends the meeting and starts the summary | v2 |

Command phrases are stripped out of the saved transcript and logged as events instead.

## Screens

The MVP has five screens. The live screen is the product; the rest support it.

| # | Screen | Layout, top to bottom | Key interactions |
| --- | --- | --- | --- |
| 1 | Home | Greeting and "My open items" count · **big record button** (about 45% of the screen width, centered) · the 3 most recent meetings | Tap button → Live. Tap a meeting → Detail |
| 2 | Live | Timer and stop · **action tray** (count, 3 newest, expandable) and amber **Missed** chip · live transcript filling the rest of the screen · small floating mic-level ring | Swipe items to confirm or dismiss. Tap Missed → gap sheet. Tap a line to bookmark it. Tap a speaker to rename |
| 3 | Gap sheet | Bottom sheet: up to 3 gaps, each a question with its source quote and a "Resolved" button | Tap a quote to jump to the transcript. Swipe down to close |
| 4 | Meeting detail | Title, date, attendees · **TL;DR** · action items as checkboxes · unresolved clarifications · summary · key ideas and decisions · transcript with audio scrubber | Check items off. Share or export. Tap a line to play the audio from there |
| 5 | Library | Search bar · filter chips (open items, owner, date) · meetings newest first, each with title, TL;DR line and open-item count | Search across all transcripts. Swipe to delete |

**Design rules.** Dark mode first, since phones sit on tables in dim rooms. Nothing on the live screen needs reading from more than 50 cm away. Every live-screen tap target is at least 48 pt. The record button pulses gently while recording, so anyone at the table can see it's on.

## Technical architecture

The pipeline runs on two clocks. Streaming speech-to-text produces the transcript in real time, and a separate LLM loop re-reads a rolling window every 15 s to update action items and gaps. A full-quality LLM pass runs once when the meeting ends.

### Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App | React Native + Expo (TypeScript) | One codebase for iOS and Android, fast to iterate |
| Audio | `expo-audio` / native module, 16 kHz mono, 10 s Opus chunks saved locally | Background-safe, survives crashes |
| Streaming speech-to-text | Deepgram Nova (streaming, speaker labels) via WebSocket | Under 300 ms latency, speaker labels built in; AssemblyAI is the fallback |
| Live LLM loop | A fast small model (Claude Haiku class) with JSON output | Cheap enough to run every 15 s |
| Post-meeting pass | A frontier model (Claude Sonnet class) on the full transcript | Best summary quality, runs once |
| Backend | Supabase (Postgres, Auth, Storage) + one edge function relay | Keeps API keys off the device, one vendor |
| Search | Postgres full-text search in the MVP; pgvector for semantic search in v2 | No extra infrastructure |

### Live loop (every 15 s or on a command)

1. Input: the last 3 minutes of transcript, plus the current action items and open gaps as JSON.
2. One structured call returns `{new_items, updated_items, new_gaps, resolved_gap_ids}`.
3. Client-side merge: locked (user-edited) items are never touched; duplicates are matched by similarity ≥ 0.85.
4. Gaps under 0.7 confidence are dropped; at most 3 new gaps per 5 minutes are shown.

### Latency budget

| Step | Target |
| --- | --- |
| Tap → recording | < 500 ms |
| Speech → transcript word on screen | < 1 s |
| Spoken task → action item appears | < 20 s |
| Voice command → response on screen | < 3 s |
| Stop → summary ready (60-minute meeting) | < 30 s |

### Data model

- `meeting` (id, user\_id, title, started\_at, duration\_s, tldr, summary\_md, status)
- `speaker` (id, meeting\_id, label, display\_name)
- `segment` (id, meeting\_id, speaker\_id, t\_start\_ms, t\_end\_ms, text, is\_bookmarked)
- `action_item` (id, meeting\_id, task, owner\_speaker\_id, due\_date, source\_segment\_id, confidence, status, locked)
- `gap` (id, meeting\_id, type, question, source\_segment\_id, confidence, status: open / resolved / dismissed)
- `decision` (id, meeting\_id, text, source\_segment\_id)

### Unit cost (60-minute meeting, estimate)

Speech-to-text is about $0.35–0.45, the live loop (240 calls) about $0.10–0.20, and the post-meeting pass about $0.05–0.10. That's roughly **$0.50–0.75 per meeting hour**, so a $15/month plan stays margin-positive up to about 15 meeting hours a month. These figures are from memory and approximate; check current vendor pricing before setting the price.

## Privacy, consent and legal

Consent is built into the product, not left to the user. California, where you're based, is an all-party-consent state for recording private conversations (Penal Code §632), as are about 10 other US states.

- **Consent prompt on first tap of every meeting.** Huddle shows a one-line script to read aloud ("I'm recording this with Huddle for notes, is everyone OK with that?") and a "Got consent" button. The timestamp is logged with the meeting.
- **Always-visible recording indicator**: a pulsing button, plus the operating system's mic indicator.
- **Audio retention:** audio is deleted 30 days after the meeting by default (configurable from 0 days to forever). Transcripts and summaries are kept until the user deletes them.
- **No training on user data.** Use API vendors that don't train on inputs by default, and say so in the privacy policy.
- Encrypted in transit (TLS) and at rest (Supabase storage encryption). Per-user row-level security on every table.
- "Off the record" voice command (v2) for sensitive parts of a conversation.
- Not legal advice. Get a short review of the consent flow and privacy policy by a privacy lawyer before the public launch.

## Scope, metrics, risks and plan

### MVP vs. later

| In the MVP (6 weeks) | v2 | Later |
| --- | --- | --- |
| One-tap record, background-safe | On-device wake word | Calendar auto-titles and attendees |
| Live transcript with speaker labels | "Off the record", "What's open?", "Stop" | Push action items to Linear, Asana, Notion or Todoist |
| Live action tray | Semantic search (pgvector) | Team workspaces, shared items |
| Missed chip with 6 gap types | Voice-matched speaker names across meetings | Desktop and web companion for calls |
| 7 core voice commands | Android polish, widgets | Multiple languages |
| Post-meeting TL;DR, summary, items, ideas | Reminder push for overdue items | Coaching ("you leave 40% of items unowned") |
| Library with full-text search, export |  |  |

### Metrics

- **North star:** action items completed within 7 days, per meeting.
- Gap usefulness: share of gaps acted on or resolved. Target ≥ 40%; under 20% means the engine is noise.
- Item precision: share of auto-extracted items kept (not dismissed). Target ≥ 80%.
- Activation: second meeting recorded within 7 days of the first. Target ≥ 50%.
- Retention: weekly active recorders at week 4. Target ≥ 30%.

### Risks

| Risk | Mitigation |
| --- | --- |
| Gap nudges feel naggy, so users turn them off | Passive by default, confidence ≥ 0.7, at most 3 per 5 minutes, measure the dismiss rate |
| Speaker labels break in noisy rooms | One-tap relabel; the action owner falls back to "Unassigned" plus a gap |
| Incumbents copy live gaps | Move fast on the voice-command and in-person niche; build cross-meeting "open items" lock-in |
| Recording-consent liability | Built-in consent script and log, all-party default, legal review |
| Cost spikes on long meetings | Cap the live loop's window at 3 minutes; pause the loop after 60 s of silence |

### Open questions

- Pricing: free tier at 5 hours a month, then $12–15 a month? Validate in beta.
- Target user: start with founders and small-team PMs, or go after field and trades teams (site walks, client visits)?
- Name: "Huddle" collides with Slack Huddles. Pick a final name before the App Store listing.

### Build plan (6 weeks)

1. **Week 1:** Expo scaffold, record button, background audio, local chunk storage.
2. **Week 2:** Deepgram streaming, live transcript UI, speaker labels and renaming.
3. **Week 3:** Live LLM loop, action tray, merge and lock logic.
4. **Week 4:** Gap engine, Missed chip and sheet, voice-command parser.
5. **Week 5:** Post-meeting pass, Detail and Library screens, search, export.
6. **Week 6:** Consent flow, retention settings, polish, TestFlight to 10–20 beta users. Use it yourself for 2 weeks in parallel and tune the gap thresholds on your own meetings.
