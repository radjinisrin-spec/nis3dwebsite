# Intake: brief, inspirations, direction

Talk to the user in their language. Ask only what is missing, in ONE message,
grouped. If a non-blocking answer is missing, decide, write the assumption in BRIEF.md and move on.

## What to collect

| Topic | Questions | Default if unanswered |
|---|---|---|
| Client | Who is it? Site URL if one exists? Activity, city, audience? | Read the existing site completely (Playwright) |
| Goal | What must the visitor do or feel? (contact, buy, be convinced, discover) | "Understand the identity and make contact" |
| Content | Real texts, pages to cover, languages | Reuse the existing site's texts; FR + EN if the client has both |
| Assets | Logo, photos, videos, 3D models (GLB), plans, fonts | Procedural 3D + client photos; brand fonts from the existing site |
| Inspirations | Sites, videos, images, moodboards the user likes; what exactly they like in each | Ask; never start the direction without at least the user's "direction to take" |
| Direction | The user's intent for the experience: mood, story, key moment, things to avoid | Propose 2 directions, let them pick |
| Constraints | Deadline, hosting (Netlify by default), CMS, performance targets, devices | Static site on Netlify, desktop + mobile |
| Rights | Can the client's photos/texts be published? Repo private? | Keep repo private, warn before any public deploy |

## BRIEF.md template (write it in the project root)

```markdown
# Brief: <project>
Client: … | Site: … | Languages: FR / EN
Goal: …
Audience: …
Content source: …
Assets available: …
Inspirations (with what to take from each, principle only):
- <url or file> → <what to take> / <what NOT to take>
Direction given by the user: …
Constraints: …
Assumptions I made: …
```

## Handling inspirations (the user will provide them)

See `inspirations.md`. Every inspiration becomes a line "principle to take / thing to avoid". Never copy a site, its
assets, its identity or its code. If the user asks to "redo site X", build an original experience with the same
qualities (pacing, camera language, material mood), not a recreation.

## Before building: present the direction

Show a short summary (idea, story thread, signature moment, chapters, stack) and wait for the user's OK.
For an existing client site, also say what is kept / changed / added.
