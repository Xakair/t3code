import { useAtomValue } from "@effect/atom-react";
import {
  parseScopedProjectKey,
  scopedThreadKey,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useNavigate } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { T, useGT, useMessages, Var } from "gt-react";
import { CompassIcon, CopyIcon, GitBranchIcon, ImageIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";

import { resolveThreadStatusPill, type ThreadStatusPill } from "../components/Sidebar.logic";
import { useComposerDraftStore } from "../composerDraftStore";
import { cn } from "../lib/utils";
import { projectEnvironment } from "../state/projects";
import { useProject, useVisibleThreadShells } from "../state/entities";
import { buildThreadRouteParams, type ThreadRouteTarget } from "../threadRoutes";
import companionDefaultImage from "./companion.svg";
import { companionProjectKeyFor, setCompanionImage, useHubState } from "./hubStore";

const BRIEF_PATH = ".t3/brief.md";

function useTargetThreadKey(target: ThreadRouteTarget | null): string | null {
  const draftSession = useComposerDraftStore((store) =>
    target?.kind === "draft" ? store.getDraftSession(target.draftId) : null,
  );
  if (target === null) return null;
  if (target.kind === "server") return scopedThreadKey(target.threadRef);
  return draftSession
    ? scopedThreadKey(scopeThreadRef(draftSession.environmentId, draftSession.threadId))
    : null;
}

/**
 * Wraps the open thread with the Hub's side panels when that thread is a project's companion.
 * Every other thread renders exactly as upstream does.
 */
export function HubFrame({
  target,
  children,
}: {
  readonly target: ThreadRouteTarget | null;
  readonly children: ReactNode;
}) {
  const hub = useHubState();
  const threadKey = useTargetThreadKey(target);
  const projectKey = threadKey === null ? null : companionProjectKeyFor(hub, threadKey);
  if (projectKey === null || threadKey === null) return children;
  return (
    <HubLayout projectKey={projectKey} companionThreadKey={threadKey}>
      {children}
    </HubLayout>
  );
}

function HubLayout({
  projectKey,
  companionThreadKey,
  children,
}: {
  readonly projectKey: string;
  readonly companionThreadKey: string;
  readonly children: ReactNode;
}) {
  const projectRef = parseScopedProjectKey(projectKey);
  const project = useProject(projectRef);
  const shells = useVisibleThreadShells();
  const projectThreads = project
    ? shells.filter(
        (thread) =>
          thread.environmentId === project.environmentId &&
          thread.projectId === project.id &&
          thread.archivedAt === null &&
          scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)) !== companionThreadKey,
      )
    : [];

  return (
    <div className="flex h-svh min-h-0 min-w-0 flex-1 overflow-hidden bg-background md:h-dvh">
      <aside className="hidden w-56 shrink-0 flex-col border-e border-border/60 lg:flex">
        <ThreadsPanel threads={projectThreads} />
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <CompanionHeader
          projectName={project?.title ?? null}
          brief={
            project ? (
              <BriefDirection environmentId={project.environmentId} cwd={project.workspaceRoot} />
            ) : null
          }
        />
        <div className="flex min-h-0 flex-1 [&>main]:h-auto! [&>main]:min-h-0">{children}</div>
      </div>
      <aside className="hidden w-64 shrink-0 flex-col border-s border-border/60 pt-10 xl:flex">
        {project ? (
          <ContextPanel
            environmentId={project.environmentId}
            cwd={project.workspaceRoot}
            threads={projectThreads}
          />
        ) : null}
      </aside>
    </div>
  );
}

function CompanionHeader({
  projectName,
  brief,
}: {
  readonly projectName: string | null;
  readonly brief: ReactNode;
}) {
  const hub = useHubState();
  const gt = useGT();
  const fileInput = useRef<HTMLInputElement>(null);
  const image = hub.companionImage ?? companionDefaultImage;

  const pickImage = (file: File | undefined) => {
    if (!file || file.size > 2_000_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setCompanionImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex shrink-0 items-end gap-4 border-b border-border/60 bg-linear-to-b from-primary/8 to-transparent px-5 pt-3">
      <button
        type="button"
        className="group relative -mb-px shrink-0"
        aria-label={gt`Change companion picture (right-click to reset)`}
        onClick={() => fileInput.current?.click()}
        onContextMenu={(event) => {
          event.preventDefault();
          setCompanionImage(null);
        }}
      >
        <img
          src={image}
          alt={gt`Companion`}
          className="h-32 w-auto select-none object-contain drop-shadow-sm"
          draggable={false}
        />
        <span className="absolute end-1 top-1 hidden rounded-md bg-background/80 p-1 text-muted-foreground group-hover:block">
          <ImageIcon className="size-3.5" />
        </span>
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => pickImage(event.target.files?.[0])}
      />
      <div className="min-w-0 flex-1 pb-4">
        <div className="text-xs font-medium tracking-wide text-primary uppercase">
          {projectName ? (
            <T>
              Companion · <Var>{projectName}</Var>
            </T>
          ) : (
            <T>Companion</T>
          )}
        </div>
        <div className="mt-1 text-sm text-foreground/90">{brief}</div>
        <div className="mt-1 text-xs text-muted-foreground">
          <T>Talk or type below. Ask it to spin ideas off into their own threads.</T>
        </div>
      </div>
    </div>
  );
}

function useBrief(environmentId: string, cwd: string) {
  const result = useAtomValue(
    projectEnvironment.readFile({
      environmentId: environmentId as never,
      input: { cwd, relativePath: BRIEF_PATH, allowMissing: true },
    }),
  );
  const data = AsyncResult.getOrElse(result, () => null);
  if (data === null || data.exists === false) return null;
  return data.contents;
}

function BriefDirection({ environmentId, cwd }: { environmentId: string; cwd: string }) {
  const brief = useBrief(environmentId, cwd);
  const direction = brief === null ? null : extractDirection(brief);
  return (
    <span className="flex items-start gap-1.5">
      <CompassIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
      {direction ?? (
        <span className="text-muted-foreground italic">
          <T>No direction yet. Tell your companion what this project is about.</T>
        </span>
      )}
    </span>
  );
}

/** First non-heading line under a "Direction" heading, else the first prose line. */
function extractDirection(brief: string): string | null {
  const lines = brief.split(/\r?\n/).map((line) => line.trim());
  const heading = lines.findIndex((line) => /^#+\s*direction\b/i.test(line));
  const pool = heading >= 0 ? lines.slice(heading + 1) : lines;
  const line = pool.find((candidate) => candidate.length > 0 && !candidate.startsWith("#"));
  return line ? line.replace(/^[-*]\s*/, "") : null;
}

type Group = "needs-you" | "working" | "recent";

const WORKING_STATUSES = new Set(["running", "waiting", "preparing", "starting", "queued"]);

function groupFor(thread: EnvironmentThreadShell): Group {
  if (
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.hasActionableProposedPlan ||
    (thread.pendingSubagentRequest ?? null) !== null ||
    (thread.pendingGuestMessageCount ?? 0) > 0
  ) {
    return "needs-you";
  }
  if (thread.remoteWorking || WORKING_STATUSES.has(thread.runtime?.status ?? "")) return "working";
  return "recent";
}

function ThreadsPanel({ threads }: { readonly threads: ReadonlyArray<EnvironmentThreadShell> }) {
  const rows = threads
    .map((thread) => {
      const pill = resolveThreadStatusPill({ thread });
      return { thread, pill, group: groupFor(thread) };
    })
    .toSorted((a, b) => b.thread.updatedAt.localeCompare(a.thread.updatedAt));
  const gt = useGT();
  const sections: ReadonlyArray<{ group: Group; title: string; limit: number }> = [
    { group: "needs-you", title: gt`Needs you`, limit: 50 },
    { group: "working", title: gt`Working`, limit: 50 },
    { group: "recent", title: gt`Recent`, limit: 12 },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-3">
      <div className="px-2 pb-2 text-xs font-semibold text-muted-foreground">
        <T>Threads</T>
      </div>
      {threads.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">
          <T>No threads yet. Ask your companion to start one.</T>
        </p>
      ) : null}
      {sections.map((section) => {
        const items = rows.filter((row) => row.group === section.group).slice(0, section.limit);
        if (items.length === 0) return null;
        return (
          <section key={section.group} className="mb-3">
            <div
              className={cn(
                "px-2 pb-1 text-2xs font-medium tracking-wide uppercase",
                section.group === "needs-you" ? "text-warning" : "text-muted-foreground/80",
              )}
            >
              {section.title} · {items.length}
            </div>
            {items.map(({ thread, pill }) => (
              <ThreadRow key={`${thread.environmentId}:${thread.id}`} thread={thread} pill={pill} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function ThreadRow({
  thread,
  pill,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly pill: ThreadStatusPill | null;
}) {
  const navigate = useNavigate();
  const m = useMessages();
  const gt = useGT();
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  return (
    <div className="group flex items-center gap-1 rounded-md hover:bg-accent/60">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-start"
        onClick={() =>
          void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) })
        }
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            pill?.dotClass ?? "bg-muted-foreground/30",
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{thread.title || gt`Untitled`}</span>
          {pill ? (
            <span className={cn("block truncate text-2xs", pill.colorClass)}>{m(pill.label)}</span>
          ) : thread.branch ? (
            <span className="block truncate text-2xs text-muted-foreground">{thread.branch}</span>
          ) : null}
        </span>
      </button>
      <button
        type="button"
        aria-label={gt`Copy thread ID`}
        className="me-1 hidden rounded p-1 text-muted-foreground hover:text-foreground group-hover:block"
        onClick={() => void navigator.clipboard.writeText(thread.id).catch(() => undefined)}
      >
        <CopyIcon className="size-3.5" />
      </button>
    </div>
  );
}

function ContextPanel({
  environmentId,
  cwd,
  threads,
}: {
  readonly environmentId: string;
  readonly cwd: string;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const brief = useBrief(environmentId, cwd);
  const gt = useGT();
  const branches = new Map<string, EnvironmentThreadShell[]>();
  for (const thread of threads) {
    if (!thread.branch) continue;
    branches.set(thread.branch, [...(branches.get(thread.branch) ?? []), thread]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
      <div className="pb-2 text-xs font-semibold text-muted-foreground">
        <T>What it knows</T>
      </div>
      {brief === null ? (
        <p className="text-xs text-muted-foreground">
          <T>
            Nothing yet. As you talk, your companion keeps <code>.t3/brief.md</code> up to date:
            direction, principles, features and decisions. Every thread can read it.
          </T>
        </p>
      ) : (
        <div className="text-xs leading-relaxed whitespace-pre-wrap text-foreground/85">
          {brief.length > 4000 ? `${brief.slice(0, 4000)}…` : brief}
        </div>
      )}

      <div className="mt-6 flex items-center gap-1.5 pb-2 text-xs font-semibold text-muted-foreground">
        <GitBranchIcon className="size-3.5" />
        <T>Branches</T>
      </div>
      {branches.size === 0 ? (
        <p className="text-xs text-muted-foreground">
          <T>No threads on branches yet.</T>
        </p>
      ) : (
        <ul className="space-y-2">
          {[...branches.entries()].map(([branch, owners]) => (
            <li key={branch} className="text-xs">
              <div className="truncate font-mono text-foreground/90">{branch}</div>
              <div className="truncate text-muted-foreground">
                {owners.some((owner) => owner.worktreePath) ? `${gt`worktree`} · ` : ""}
                {owners.map((owner) => owner.title || gt`Untitled`).join(", ")}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-2xs text-muted-foreground/70">
        <T>Coming later: ahead/behind main, uncommitted changes and overlap warnings.</T>
      </p>
    </div>
  );
}
