import { useAtomValue } from "@effect/atom-react";
import {
  parseScopedProjectKey,
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import { T, useGT } from "gt-react";
import { CompassIcon, ImageIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";

import { useComposerDraftStore } from "../composerDraftStore";
import { projectEnvironment } from "../state/projects";
import { useProject, useQuietThreadShell, useVisibleThreadShells } from "../state/entities";
import type { ThreadRouteTarget } from "../threadRoutes";
import companionDefaultImage from "./companion.webp";
import { HubBranches } from "./HubBranches";
import { HubThreads } from "./HubThreads";
import { setCompanionImage, useHubState } from "./hubStore";

const BRIEF_PATH = ".t3/brief.md";

/** The open thread's key and project key, for both server threads and unsent drafts. */
function useTargetIdentity(target: ThreadRouteTarget | null) {
  const serverRef = target?.kind === "server" ? target.threadRef : null;
  const shell = useQuietThreadShell(serverRef);
  const draftSession = useComposerDraftStore((store) =>
    target?.kind === "draft"
      ? store.getDraftSession(target.draftId)
      : serverRef
        ? store.getDraftSessionByRef(serverRef)
        : null,
  );
  if (shell !== null) {
    return {
      threadKey: scopedThreadKey(scopeThreadRef(shell.environmentId, shell.id)),
      projectKey: scopedProjectKey(scopeProjectRef(shell.environmentId, shell.projectId)),
    };
  }
  if (draftSession === null) return null;
  return {
    threadKey: scopedThreadKey(scopeThreadRef(draftSession.environmentId, draftSession.threadId)),
    projectKey: scopedProjectKey(
      scopeProjectRef(draftSession.environmentId, draftSession.projectId),
    ),
  };
}

/**
 * Wraps every thread of a project that has a main thread with the Hub's side panels. The
 * companion only shows on the main thread itself. Other projects render exactly as upstream.
 */
export function HubFrame({
  target,
  children,
}: {
  readonly target: ThreadRouteTarget | null;
  readonly children: ReactNode;
}) {
  const hub = useHubState();
  const identity = useTargetIdentity(target);
  const mainThreadKey = identity ? (hub.companions[identity.projectKey] ?? null) : null;
  if (identity === null || mainThreadKey === null) return children;
  return (
    <HubLayout projectKey={identity.projectKey} isMainThread={identity.threadKey === mainThreadKey}>
      {children}
    </HubLayout>
  );
}

function HubLayout({
  projectKey,
  isMainThread,
  children,
}: {
  readonly projectKey: string;
  readonly isMainThread: boolean;
  readonly children: ReactNode;
}) {
  const project = useProject(parseScopedProjectKey(projectKey));
  const shells = useVisibleThreadShells();
  const projectThreads = project
    ? shells.filter(
        (thread) =>
          thread.environmentId === project.environmentId &&
          thread.projectId === project.id &&
          thread.archivedAt === null,
      )
    : [];

  return (
    <div className="flex h-svh min-h-0 min-w-0 flex-1 overflow-hidden bg-background md:h-dvh">
      <aside className="hidden w-56 shrink-0 flex-col border-e border-border/60 lg:flex">
        <HubThreads currentProjectKey={projectKey} />
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isMainThread && project ? (
          <CompanionHeader
            projectName={project.title}
            environmentId={project.environmentId}
            cwd={project.workspaceRoot}
          />
        ) : null}
        <div className="flex min-h-0 flex-1 [&>main]:h-auto! [&>main]:min-h-0">{children}</div>
      </div>
      <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-s border-border/60 px-4 pt-12 pb-4 xl:flex">
        {project ? (
          <>
            <HubBranches
              environmentId={project.environmentId}
              projectKey={projectKey}
              workspaceRoot={project.workspaceRoot}
              threads={projectThreads}
            />
            <BriefPanel environmentId={project.environmentId} cwd={project.workspaceRoot} />
          </>
        ) : null}
      </aside>
    </div>
  );
}

function CompanionHeader({
  projectName,
  environmentId,
  cwd,
}: {
  readonly projectName: string;
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}) {
  const hub = useHubState();
  const gt = useGT();
  const fileInput = useRef<HTMLInputElement>(null);
  const brief = useBrief(environmentId, cwd);
  const direction = brief === null ? null : extractDirection(brief);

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
        className="group relative -mb-px shrink-0 overflow-hidden rounded-t-xl"
        aria-label={gt`Change companion picture (right-click to reset)`}
        onClick={() => fileInput.current?.click()}
        onContextMenu={(event) => {
          event.preventDefault();
          setCompanionImage(null);
        }}
      >
        <img
          src={hub.companionImage ?? companionDefaultImage}
          alt={gt`Companion`}
          className="h-36 w-auto select-none object-cover"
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
        <div className="truncate text-xs font-medium tracking-wide text-primary uppercase">
          {projectName}
        </div>
        <div className="mt-1 flex items-start gap-1.5 text-sm text-foreground/90">
          <CompassIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
          {direction ?? (
            <span className="text-muted-foreground italic">
              <T>No direction yet. Tell me what this project is about.</T>
            </span>
          )}
        </div>
        <div className="mt-1 text-xs text-muted-foreground">
          <T>Talk or type below. Ask me to spin ideas off into their own threads.</T>
        </div>
      </div>
    </div>
  );
}

function useBrief(environmentId: EnvironmentId, cwd: string) {
  const result = useAtomValue(
    projectEnvironment.readFile({
      environmentId,
      input: { cwd, relativePath: BRIEF_PATH, allowMissing: true },
    }),
  );
  const data = AsyncResult.getOrElse(result, () => null);
  if (data === null || data.exists === false) return null;
  return data.contents;
}

/** First non-heading line under a "Direction" heading, else the first prose line. */
function extractDirection(brief: string): string | null {
  const lines = brief.split(/\r?\n/).map((line) => line.trim());
  const heading = lines.findIndex((line) => /^#+\s*direction\b/i.test(line));
  const pool = heading >= 0 ? lines.slice(heading + 1) : lines;
  const line = pool.find((candidate) => candidate.length > 0 && !candidate.startsWith("#"));
  return line ? line.replace(/^[-*]\s*/, "") : null;
}

function BriefPanel({ environmentId, cwd }: { environmentId: EnvironmentId; cwd: string }) {
  const brief = useBrief(environmentId, cwd);
  return (
    <div className="mt-6">
      <div className="pb-2 text-xs font-semibold text-muted-foreground">
        <T>What it knows</T>
      </div>
      {brief === null ? (
        <p className="text-xs text-muted-foreground">
          <T>
            Nothing yet. As you talk, the main thread keeps <code>.t3/brief.md</code> up to date:
            direction, principles, features and decisions. Every thread can read it.
          </T>
        </p>
      ) : (
        <div className="text-xs leading-relaxed whitespace-pre-wrap text-foreground/85">
          {brief.length > 4000 ? `${brief.slice(0, 4000)}…` : brief}
        </div>
      )}
    </div>
  );
}
