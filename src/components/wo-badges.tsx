import { PRIORITY_LABEL, PRIORITY_STYLE, STATUS_LABEL, STATUS_STYLE, type WoPriority, type WoStatus } from "@/lib/wo";

export function StatusBadge({ status }: { status: WoStatus }) {
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: WoPriority }) {
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${PRIORITY_STYLE[priority]}`}>{PRIORITY_LABEL[priority]}</span>;
}
