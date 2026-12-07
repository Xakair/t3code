import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import { ChevronRightIcon, CopyIcon, HouseIcon } from "lucide-react";
import { useState } from "react";

import { resolveThreadStatusPill, sortScopedProjectsForSidebar } from "../components/Sidebar.logic";
import { cn } from "../lib/utils";
import { useProjects, useVisibleThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { useHubState } from "./hubStore";

const WORKING_STATUSES = new Set(["running", "waiting", "preparing", "starting", "queued"]);
const RECENT_LIMIT = 8;

type Group = 0 | 1 | 2;

/** 0 needs you, 1 working, 2 everything else. */
function groupFor(thread: EnvironmentThreadShell): Group {
  if (
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.hasActionableProposedPlan ||
    (thread.pendingSubagentRequest ?? null) !== null ||
    (thread.pendingGuestMessageCount ?? 0) > 0
  ) {
    return 0;
  }
  if (thread.remoteWorking || WORKING_STATUSES.has(thread.runtime?.status ?? "")) return 1;
  return 2;
}

const threadKeyOf = (thread: EnvironmentThreadShell) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
const projectKeyOf = (project: EnvironmentProject) =>
  scopedProjectKey(scopeProjectRef(project.environmentId, project.id));

/** Every project's threads, grouped by project; the open thread's project comes first. */
export function HubThreads({ currentProjectKey }: { readonly currentProjectKey: string }) {
  const hub = useHubState();
  const projects = useProjects();
  const shells = useVisibleThreadShells();
  const sorted = sortScopedProjectsForSidebar(
    projects.filter((project) => project.archivedAt == null),
    shells,
    "updated_at",
  ).toSorted(
    (a, b) =>
      Number(projectKeyOf(b) === currentProjectKey) - Number(projectKeyOf(a) === currentProjectKey),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-3">
      <div className="px-2 pb-2 text-xs font-semibold text-muted-foreground">
        <T>Projects</T>
      </div>
      {sorted.map((project) => {
        const key = projectKeyOf(project);
        return (
          <ProjectGroup
            key={key}
            project={project}
            isCurrent={key === currentProjectKey}
            mainThreadKey={hub.companions[key] ?? null}
            threads={shells.filter(
              (thread) =>
                thread.environmentId === project.environmentId &&
                thread.projectId === project.id &&
                thread.archivedAt === null,
            )}
          />
        );
      })}
    </div>
  );
}

function ProjectGroup({
  project,
  isCurrent,
  mainThreadKey,
  threads,
}: {
  readonly project: EnvironmentProject;
  readonly isCurrent: boolean;
  readonly mainThreadKey: string | null;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const [open, setOpen] = useState(isCurrent);
  const mainThread = threads.find((thread) => threadKeyOf(thread) === mainThreadKey) ?? null;
  const rows = threads
    .filter((thread) => thread !== mainThread)
    .map((thread) => ({ thread, group: groupFor(thread) }))
    .toSorted((a, b) => a.group - b.group || b.thread.updatedAt.localeCompare(a.thread.updatedAt));
  const needsYou = rows.filter((row) => row.group === 0).length;
  const visible = rows.filter((row, index) => row.group < 2 || index < RECENT_LIMIT);

  return (
    <section className="mb-1">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-start hover:bg-accent/60"
      >
        <ChevronRightIcon
          className={cn("size-3.5 shrink-0 text-muted-foreground", open && "rotate-90")}
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm",
            isCurrent ? "font-semibold" : "text-foreground/85",
          )}
        >
          {project.title}
        </span>
        {needsYou > 0 ? (
          <span className="rounded-full bg-warning/15 px-1.5 text-2xs font-medium text-warning">
            {needsYou}
          </span>
        ) : (
          <span className="text-2xs text-muted-foreground">{threads.length}</span>
        )}
      </button>
      {open ? (
        <div className="ms-3 border-s border-border/60 ps-1">
          {mainThread ? <ThreadRow thread={mainThread} isMain /> : null}
          {visible.map(({ thread }) => (
            <ThreadRow key={threadKeyOf(thread)} thread={thread} isMain={false} />
          ))}
          {visible.length === 0 && mainThread === null ? (
            <p className="px-2 py-1 text-2xs text-muted-foreground">
              <T>No threads yet.</T>
            </p>
          ) : null}
          {rows.length > visible.length ? (
            <p className="px-2 py-1 text-2xs text-muted-foreground">
              <T>
                <Var>{rows.length - visible.length}</Var> older in the sidebar
              </T>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ThreadRow({
  thread,
  isMain,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly isMain: boolean;
}) {
  const navigate = useNavigate();
  const m = useMessages();
  const gt = useGT();
  const pill = resolveThreadStatusPill({ thread });
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  return (
    <div className="group flex items-center gap-1 rounded-md hover:bg-accent/60">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-start"
        onClick={() =>
          void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) })
        }
      >
        {isMain ? (
          <HouseIcon className="size-3 shrink-0 text-primary" />
        ) : (
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              pill?.dotClass ?? "bg-muted-foreground/30",
            )}
          />
        )}
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm", isMain && "font-medium")}>
            {isMain ? gt`Main thread` : thread.title || gt`Untitled`}
          </span>
          {pill ? (
            <span className={cn("block truncate text-2xs", pill.colorClass)}>{m(pill.label)}</span>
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
