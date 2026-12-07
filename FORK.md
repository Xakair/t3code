# Fork notes: T3 Code + Hub

This fork adds a **Hub**: one companion thread per project that you talk to (type or dictate), with the project's other threads on the left and what the agents know about the project on the right.

## How it works

- Open the Hub from the house icon at the bottom of the sidebar (`/hub`). Pick a project and start talking. That creates the project's **companion thread**, seeded with a short role prompt that tells it to spin work off into separate threads and to keep `.t3/brief.md` current.
- The companion is a normal T3 Code thread, so dictation, models, approvals and everything else work unchanged. The Hub only wraps it with:
  - **left**: the project's other threads, grouped into Needs you / Working / Recent, with a copy-ID button on each row
  - **center**: the companion picture (click to use your own image, right-click to reset) and the project direction, read from `.t3/brief.md`
  - **right**: the full brief ("What it knows") and the branches that threads are on (conceptual for now)
- Which thread is a project's companion is stored in this browser's localStorage (`t3hub:state:v1`).

## Staying in sync with upstream

All Hub code lives in `apps/web/src/hub/` plus one new route, `apps/web/src/routes/_chat.hub.tsx`. Only these upstream files are edited:

| File                                                | Change                                              |
| --------------------------------------------------- | --------------------------------------------------- |
| `apps/web/src/routes/_chat.tsx`                     | wraps `ThreadRouteView` in `<HubFrame>` (3 lines)   |
| `apps/web/src/components/sidebar/SidebarChrome.tsx` | adds the Hub button to the sidebar footer           |
| `apps/web/src/routeTree.gen.ts`                     | generated; regenerate it instead of merging by hand |

To pull in upstream changes:

```sh
git fetch upstream
git merge upstream/main
# On a conflict in routeTree.gen.ts, take upstream's version, then let Vite regenerate it:
#   git checkout --theirs apps/web/src/routeTree.gen.ts && vp run dev
```

## Ideas not built yet

- MCP tools for the brief (`brief_read` / `brief_update`), ideas (`idea_add`, `idea_update_status`), `report_status`, `branches_overview`, `speak`
- Branch health on the right: ahead/behind main, uncommitted changes, overlapping files
- Spoken replies from the companion, and an animated companion
