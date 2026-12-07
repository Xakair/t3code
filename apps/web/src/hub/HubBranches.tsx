import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, VcsStatusResult } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { T, useGT, Var } from "gt-react";
import { GitBranchIcon, EyeIcon, ArchiveIcon, UndoIcon } from "lucide-react";

import { PullRequestGlyph } from "../components/pullRequest/pullRequestIcons";
import { useComposerDraftStore } from "../composerDraftStore";
import { cn } from "../lib/utils";
import { vcsEnvironment } from "../state/vcs";
import { buildThreadRouteParams } from "../threadRoutes";
import { setBranchParked, useHubState } from "./hubStore";

const MERGE_PROMPT = `Please merge this branch into main. First tell me in plain language what it changes and whether main has moved on since. Bring it up to date, run the checks, then merge. Stop and ask me if anything conflicts or fails.`;

type BranchState = "merged" | "unsaved" | "ahead" | "nothing" | "parked" | "loading";

function useStatus(environmentId: EnvironmentId, cwd: string): VcsStatusResult | null {
  const result = useAtomValue(vcsEnvironment.status({ environmentId, input: { cwd } }));
  return AsyncResult.getOrElse(result, () => null);
}

function stateOf(status: VcsStatusResult | null, parked: boolean): BranchState {
  if (parked) return "parked";
  if (status === null) return "loading";
  if (status.pr?.state === "merged") return "merged";
  if (status.hasWorkingTreeChanges) return "unsaved";
  const ahead = status.aheadOfDefaultCount ?? 0;
  const lines = (status.branchChanges?.insertions ?? 0) + (status.branchChanges?.deletions ?? 0);
  if (ahead > 0 || lines > 0) return "ahead";
  return "nothing";
}

const NODE_CLASS: Record<BranchState, string> = {
  merged: "bg-success",
  unsaved: "bg-warning",
  ahead: "bg-info",
  nothing: "bg-muted-foreground/40",
  parked: "border border-dashed border-muted-foreground bg-background",
  loading: "bg-muted-foreground/20",
};

/**
 * Branches as a picture: main is the trunk, each thread's branch hangs off it with its state in
 * plain words, so someone who doesn't read git can still see what is waiting, what is done and
 * what would be left behind, and decide.
 */
export function HubBranches({
  environmentId,
  projectKey,
  workspaceRoot,
  threads,
}: {
  readonly environmentId: EnvironmentId;
  readonly projectKey: string;
  readonly workspaceRoot: string;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const root = useStatus(environmentId, workspaceRoot);
  const mainName = root?.refName ?? "main";
  const branches = threads.filter(
    (thread) =>
      thread.worktreePath !== null && thread.branch !== null && thread.branch !== mainName,
  );

  return (
    <div>
      <div className="flex items-center gap-1.5 pb-3 text-xs font-semibold text-muted-foreground">
        <GitBranchIcon className="size-3.5" />
        <T>Branches</T>
      </div>
      <div className="relative ps-5">
        <div className="absolute start-[7px] top-2 bottom-2 w-0.5 rounded-full bg-primary/40" />
        <div className="relative pb-3">
          <span className="absolute -start-5 top-1 size-3.5 rounded-full border-2 border-primary bg-background" />
          <div className="text-sm font-semibold">{mainName}</div>
          <div className="text-2xs text-muted-foreground">
            {root?.hasWorkingTreeChanges ? (
              <span className="text-warning">
                <T>Main has unsaved changes</T>
              </span>
            ) : (
              <T>The finished, shared version</T>
            )}
          </div>
        </div>
        {branches.length === 0 ? (
          <p className="pb-2 text-2xs text-muted-foreground">
            <T>No side branches. Work that a thread does in its own worktree shows up here.</T>
          </p>
        ) : (
          branches.map((thread) => (
            <BranchCard
              key={`${thread.environmentId}:${thread.id}`}
              thread={thread}
              projectKey={projectKey}
            />
          ))
        )}
      </div>
    </div>
  );
}

function BranchCard({
  thread,
  projectKey,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly projectKey: string;
}) {
  const gt = useGT();
  const hub = useHubState();
  const navigate = useNavigate();
  const branch = thread.branch ?? "";
  const branchKey = `${projectKey}|${branch}`;
  const parked = hub.parkedBranches.includes(branchKey);
  const status = useStatus(thread.environmentId, thread.worktreePath ?? "");
  const state = stateOf(status, parked);
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  const added = status?.branchChanges?.insertions ?? 0;
  const removed = status?.branchChanges?.deletions ?? 0;
  const unsavedFiles = status?.workingTree.fileCount ?? status?.workingTree.files.length ?? 0;
  const ahead = status?.aheadOfDefaultCount ?? 0;

  const openThread = () =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
  const askToMerge = () => {
    useComposerDraftStore.getState().setPrompt(ref, MERGE_PROMPT);
    openThread();
  };

  const headline = {
    merged: gt`Already in main`,
    unsaved: gt`Has unsaved work`,
    ahead: gt`Not in main yet`,
    nothing: gt`Nothing new here`,
    parked: gt`You left this behind`,
    loading: gt`Checking…`,
  }[state];

  return (
    <div className={cn("relative pb-3", state === "parked" && "opacity-60")}>
      <span className="absolute -start-3.5 top-3 h-0.5 w-3 bg-primary/40" />
      <span
        className={cn("absolute -start-[17px] top-2 size-2.5 rounded-full", NODE_CLASS[state])}
      />
      <div className="rounded-lg border border-border/70 bg-card/40 p-2.5">
        <button type="button" onClick={openThread} className="block w-full text-start">
          <div className="truncate text-sm font-medium">{thread.title || gt`Untitled`}</div>
          <div className="truncate font-mono text-2xs text-muted-foreground">{branch}</div>
        </button>
        <div className="mt-1.5 text-xs">
          <span
            className={cn(
              state === "unsaved" && "text-warning",
              state === "ahead" && "text-info",
              state === "merged" && "text-success",
              (state === "nothing" || state === "parked" || state === "loading") &&
                "text-muted-foreground",
            )}
          >
            {headline}
          </span>
          {state === "unsaved" ? (
            <span className="text-muted-foreground">
              {" · "}
              <T>
                <Var>{unsavedFiles}</Var> files
              </T>
            </span>
          ) : null}
          {state === "ahead" && ahead > 0 ? (
            <span className="text-muted-foreground">
              {" · "}
              {ahead === 1 ? (
                <T>1 saved change</T>
              ) : (
                <T>
                  <Var>{ahead}</Var> saved changes
                </T>
              )}
            </span>
          ) : null}
        </div>
        {added + removed > 0 ? <ChangeBar added={added} removed={removed} /> : null}
        {status?.pr ? (
          <div className="mt-1 truncate text-2xs text-muted-foreground">
            <T>
              Pull request #<Var>{status.pr.number}</Var> · <Var>{status.pr.state}</Var>
            </T>
          </div>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-1">
          <CardAction onClick={openThread} icon={<EyeIcon />} label={gt`Look`} />
          {state === "ahead" || state === "unsaved" ? (
            <CardAction
              onClick={askToMerge}
              icon={<PullRequestGlyph.merged />}
              label={gt`Merge…`}
            />
          ) : null}
          {parked ? (
            <CardAction
              onClick={() => setBranchParked(branchKey, false)}
              icon={<UndoIcon />}
              label={gt`Bring back`}
            />
          ) : (
            <CardAction
              onClick={() => setBranchParked(branchKey, true)}
              icon={<ArchiveIcon />}
              label={gt`Leave behind`}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ChangeBar({ added, removed }: { readonly added: number; readonly removed: number }) {
  const total = added + removed;
  return (
    <div className="mt-1.5">
      <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="bg-diff-addition" style={{ width: `${(added / total) * 100}%` }} />
        <div className="bg-diff-deletion" style={{ width: `${(removed / total) * 100}%` }} />
      </div>
      <div className="mt-0.5 text-2xs text-muted-foreground">
        <T>
          +<Var>{added}</Var> / −<Var>{removed}</Var> lines
        </T>
      </div>
    </div>
  );
}

function CardAction({
  onClick,
  icon,
  label,
}: {
  readonly onClick: () => void;
  readonly icon: React.ReactNode;
  readonly label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 text-2xs text-foreground/85 hover:bg-accent [&>svg]:size-3"
    >
      {icon}
      {label}
    </button>
  );
}
