import type { ViewDef } from "./views/types";
import type { StoredChartLinkRecord } from "./chartLinks";

type ViewIdentity = Pick<ViewDef, "key" | "label">;

export function chartRecordMatchesView(
  record: Pick<StoredChartLinkRecord, "viewKey" | "lastViewKey">,
  view: ViewIdentity,
): boolean {
  const viewKey = (record.viewKey || record.lastViewKey || "").trim();
  if (!viewKey) return false;
  if (viewKey === view.key || (view.label && viewKey === view.label)) return true;
  return viewKey.split("::").some((segment) => segment === view.key);
}

export function getUnassignedChartLinks(
  records: readonly StoredChartLinkRecord[],
  views: readonly ViewIdentity[],
): StoredChartLinkRecord[] {
  return records.filter((record) => !views.some((view) => chartRecordMatchesView(record, view)));
}
