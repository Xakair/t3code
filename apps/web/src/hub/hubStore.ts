import { useSyncExternalStore } from "react";

/**
 * Hub state that lives only in this browser: which thread is each project's companion, and an
 * optional custom companion picture. Kept out of the server on purpose so the fork stays a thin,
 * client-only layer over upstream T3 Code.
 */
interface HubState {
  /** scopedProjectKey -> scopedThreadKey of that project's companion thread. */
  readonly companions: Readonly<Record<string, string>>;
  readonly companionImage: string | null;
  /** Branch keys (`projectKey|branch`) the user chose to leave behind. */
  readonly parkedBranches: ReadonlyArray<string>;
}

const STORAGE_KEY = "t3hub:state:v1";
const EMPTY: HubState = { companions: {}, companionImage: null, parkedBranches: [] };

let state: HubState = read();
const listeners = new Set<() => void>();

function read(): HubState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<HubState>;
    return {
      companions:
        parsed.companions && typeof parsed.companions === "object" ? parsed.companions : {},
      companionImage: typeof parsed.companionImage === "string" ? parsed.companionImage : null,
      parkedBranches: Array.isArray(parsed.parkedBranches)
        ? parsed.parkedBranches.filter((key) => typeof key === "string")
        : [],
    };
  } catch {
    return EMPTY;
  }
}

function write(next: HubState) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useHubState(): HubState {
  return useSyncExternalStore(subscribe, () => state);
}

export function readCompanionThreadKey(projectKey: string): string | null {
  return state.companions[projectKey] ?? null;
}

export function setCompanionThread(projectKey: string, threadKey: string | null) {
  const companions = { ...state.companions };
  if (threadKey === null) delete companions[projectKey];
  else companions[projectKey] = threadKey;
  write({ ...state, companions });
}

/** The project key whose companion is this thread, or null. */
export function companionProjectKeyFor(hub: HubState, threadKey: string): string | null {
  for (const [projectKey, companionKey] of Object.entries(hub.companions)) {
    if (companionKey === threadKey) return projectKey;
  }
  return null;
}

export function setCompanionImage(image: string | null) {
  write({ ...state, companionImage: image });
}

export function setBranchParked(branchKey: string, parked: boolean) {
  const rest = state.parkedBranches.filter((key) => key !== branchKey);
  write({ ...state, parkedBranches: parked ? [...rest, branchKey] : rest });
}

export const COMPANION_ROLE_PROMPT = `You are my companion for this project. I mostly talk to you, often by voice, so keep replies short and conversational.

- Help me think things through. Don't implement features in this thread yourself.
- When I want something explored or built, spin it off into its own thread (one thread per feature, in its own worktree) using T3 Code's thread tools, and tell me its link.
- Keep the project brief in .t3/brief.md up to date when we decide something: direction, principles, features (idea / building / done / dropped) and key decisions with a one-line why. Other threads read it.
- When I ask what's going on, summarize the other threads in this project.

Let's start: `;
