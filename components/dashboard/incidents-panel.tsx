import Link from "next/link";
import { incidentSummary } from "@/lib/metrics";
import { INCIDENT_TYPES, INCIDENT_TYPE_LABEL } from "@/lib/incident-types";
import { Donut } from "@/components/viz/donut";
import { SectionHeader } from "@/components/ui/section-header";
import { IconAlertTriangle, IconArrowRight } from "@/components/ui/icons";

/**
 * Incidents for managers (Nov 30 review: open incidents, incident types, property damage).
 * The open count follows the Incidents page (anything not closed); the rest covers the
 * last 90 days. Types use a fixed, colour-blind-checked order, and every slice is also
 * named with its count in the legend, so colour is never the only cue.
 */
export function IncidentsPanel({ companyId, siteIds, href }: { companyId: string; siteIds: Set<string>; href: string }) {
  const s = incidentSummary(companyId, siteIds);
  const segments = INCIDENT_TYPES.map((type, i) => ({
    label: INCIDENT_TYPE_LABEL[type],
    value: s.byType.get(type) ?? 0,
    color: `var(--incident-${i + 1})`,
  }));
  const numbers = [
    { label: "Open incidents", value: s.open, note: s.notInvestigated ? `${s.notInvestigated} not investigated yet` : "All investigated", hot: s.notInvestigated > 0 },
    { label: "Property damage", value: s.propertyDamage, note: `last ${s.days} days`, hot: false },
    { label: "OSHA recordable", value: s.recordables, note: `last ${s.days} days · ${s.lostTimeDays ? `${s.lostTimeDays} lost-time day${s.lostTimeDays === 1 ? "" : "s"}` : "no lost time"}`, hot: s.recordables > 0 },
  ];

  return (
    <section className="card p-5 md:p-6" aria-label="Incidents">
      <SectionHeader
        Icon={IconAlertTriangle}
        title="Incidents"
        tone="warning"
        action={
          <Link href={href} className="flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold text-brand hover:underline">
            All incidents <IconArrowRight width={14} height={14} />
          </Link>
        }
      />
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <dl className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          {numbers.map((n) => (
            <div key={n.label} className="rounded-xl bg-surface-muted/60 p-3">
              <dt className="text-sm text-body">{n.label}</dt>
              <dd className="disp text-[28px] leading-tight">{n.value}</dd>
              <dd className={`text-[13px] ${n.hot ? "font-semibold tone-critical" : "text-body"}`}>{n.note}</dd>
            </div>
          ))}
        </dl>
        <figure className="flex flex-wrap items-center gap-5">
          <Donut
            segments={s.total ? segments.filter((x) => x.value > 0) : [{ label: "None", value: 1, color: "var(--border)" }]}
            size={140}
            stroke={16}
            center={String(s.total)}
            caption={`in ${s.days} days`}
          />
          <figcaption className="min-w-[11rem] flex-1">
            <p className="mb-2 text-sm font-bold">Incident types · last {s.days} days</p>
            <ul className="flex flex-col gap-2">
              {segments.map((x) => (
                <li key={x.label} className="flex items-center gap-2.5 text-sm">
                  <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: x.color }} />
                  <span className="flex-1 text-body">{x.label}</span>
                  <span className="font-semibold tabular-nums">{x.value}</span>
                </li>
              ))}
            </ul>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
