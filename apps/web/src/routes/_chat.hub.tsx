import { createFileRoute } from "@tanstack/react-router";

import { HubPage } from "../hub/HubPage";

export const Route = createFileRoute("/_chat/hub")({
  validateSearch: (search: Record<string, unknown>): { project?: string } =>
    typeof search.project === "string" ? { project: search.project } : {},
  component: HubRouteView,
});

function HubRouteView() {
  const { project } = Route.useSearch();
  return <HubPage project={project} />;
}
