# Fork notes: T3 Code + Hub

This fork adds a **Hub**: each project gets one **main thread** you talk to (type or dictate). It spins work off into separate threads and keeps track of where the project is heading.

## How it works

- Open the Hub from the house icon at the bottom of the sidebar (`/hub`). Pick a project and start talking. That creates the project's main thread, seeded with a short role prompt that tells it to spin work off into separate threads and to keep `.t3/brief.md` current.
- The main thread is a normal T3 Code thread, so dictation, models, approvals and everything else work unchanged.
- Every thread of a project that has a main thread gets the Hub's side panels:
  - **left**: all projects, each with its threads (main thread first, then Needs you, Working, Recent) and a copy-ID button on each row
  - **right**: a visual branch map. `main` is the trunk and each thread's worktree branch hangs off it with its state in plain words (not in main yet, has unsaved work, already in main, nothing new) and a lines-changed bar. **Look** opens the thread, **Merge…** opens it with a merge request typed into the message box (nothing is sent until you press send), and **Leave behind** marks the branch as deliberately abandoned (undo with **Bring back**). Below it is the project brief ("What it knows").
- The companion picture and project direction show only on the main thread. Click the picture to use your own image (kept in this browser only), right-click to reset.
- Which thread is a project's main thread, and which branches you left behind, are stored in this browser's localStorage (`t3hub:state:v1`).

## Credits

`apps/web/src/hub/companion.webp` is a crop of [Moe Manga Lady](https://commons.wikimedia.org/wiki/File:Moe_Manga_Lady.png) from Wikimedia Commons, released under CC0 (public domain).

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
