import {
  parseScopedThreadKey,
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { MessageCircleIcon } from "lucide-react";
import { T, useGT, Var } from "gt-react";
import { useState } from "react";

import { sortScopedProjectsForSidebar } from "../components/Sidebar.logic";
import { Button } from "../components/ui/button";
import { SidebarInset } from "../components/ui/sidebar";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { isElectron } from "../env";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { cn } from "../lib/utils";
import { useProjects, useThreadShell, useVisibleThreadShells } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import companionDefaultImage from "./companion.svg";
import { COMPANION_ROLE_PROMPT, setCompanionThread, useHubState } from "./hubStore";

/** `/hub`: pick a project and open (or start) its companion thread. */
export function HubPage({ project: requestedProject }: { readonly project?: string | undefined }) {
  const hub = useHubState();
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const handleNewThread = useNewThreadHandler();
  const navigate = useNavigate();
  const gt = useGT();
  const [starting, setStarting] = useState(false);
  const [explicitChoice, setExplicitChoice] = useState<string | null>(null);

  const sorted = sortScopedProjectsForSidebar(
    projects.filter((project) => project.archivedAt == null),
    threads,
    "updated_at",
  );
  const keyOf = (project: (typeof sorted)[number]) =>
    scopedProjectKey(scopeProjectRef(project.environmentId, project.id));
  const selectedKey =
    explicitChoice ??
    (requestedProject && sorted.some((project) => keyOf(project) === requestedProject)
      ? requestedProject
      : sorted[0]
        ? keyOf(sorted[0])
        : null);
  const selected = sorted.find((project) => keyOf(project) === selectedKey) ?? null;

  const companionKey = selectedKey === null ? null : (hub.companions[selectedKey] ?? null);
  const companionRef = companionKey === null ? null : parseScopedThreadKey(companionKey);
  const companionShell = useThreadShell(companionRef);

  // Opening the Hub lands straight in the project's companion once it exists.
  if (explicitChoice === null && companionRef !== null && companionShell !== null) {
    return (
      <Navigate
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams(companionRef)}
        replace
      />
    );
  }

  const start = async () => {
    if (selected === null || selectedKey === null) return;
    setStarting(true);
    try {
      const projectRef = scopeProjectRef(selected.environmentId, selected.id);
      const opened = await handleNewThread(projectRef, { prompt: COMPANION_ROLE_PROMPT });
      if (opened !== null) {
        setCompanionThread(
          selectedKey,
          scopedThreadKey(scopeThreadRef(selected.environmentId, opened.threadId)),
        );
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden">
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto scrollbar-gutter-both px-4 py-10">
        <img
          src={hub.companionImage ?? companionDefaultImage}
          alt={gt`Companion`}
          className="h-56 w-auto select-none object-contain"
          draggable={false}
        />
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold">
            <T>Hi! What are we working on?</T>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <T>
              Each project gets one companion to talk to. It spins ideas off into their own threads
              and keeps track of where the project is heading.
            </T>
          </p>
        </div>
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            <T>Add a project first to get started.</T>
          </p>
        ) : (
          <div className="flex max-w-xl flex-wrap justify-center gap-2">
            {sorted.slice(0, 12).map((project) => {
              const key = keyOf(project);
              const hasCompanion = hub.companions[key] !== undefined;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setExplicitChoice(key)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm transition-colors",
                    key === selectedKey
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {project.title}
                  {hasCompanion ? " ·" : ""}
                </button>
              );
            })}
          </div>
        )}
        {selected ? (
          companionRef !== null && companionShell !== null ? (
            <Button
              onClick={() =>
                void navigate({
                  to: "/$environmentId/$threadId",
                  params: buildThreadRouteParams(companionRef),
                })
              }
            >
              <MessageCircleIcon />
              <T>
                Continue with <Var>{selected.title}</Var>
              </T>
            </Button>
          ) : (
            <Button onClick={() => void start()} disabled={starting}>
              <MessageCircleIcon />
              <T>
                Start talking about <Var>{selected.title}</Var>
              </T>
            </Button>
          )
        ) : null}
      </div>
    </SidebarInset>
  );
}
