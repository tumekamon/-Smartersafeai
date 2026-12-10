import Link from "next/link";
import { disciplineFor, levelLabel } from "@/lib/discipline";
import { plansFor, plansToSign, signedCount } from "@/lib/ptp";
import { checkInDay } from "@/lib/check-in";
import { sitesFor } from "@/lib/scope";
import { IconChevronRight, IconFileCheck } from "@/components/ui/icons";
import type { User } from "@/lib/types";

/**
 * On Home: what this person must sign today (pre-task plan, a disciplinary action), and
 * for a supervisor, whether each of their sites has its plan in.
 */
export function SignPrompt({ user, now }: { user: User; now: number }) {
  const lines: { key: string; href: string; title: string; sub: string; hot: boolean }[] = [];
  const toSign = plansToSign(user, now);
  for (const p of toSign) lines.push({ key: p.id, href: `/pre-task-plans/${p.id}`, title: "Sign today's pre-task plan", sub: p.task, hot: true });
  for (const d of disciplineFor(user).filter((x) => x.userId === user.id && !x.acknowledgedAt))
    lines.push({ key: d.id, href: `/discipline/${d.id}`, title: `${levelLabel(d.level)}: read and sign`, sub: d.category, hot: true });

  if (user.role === "SUPERVISOR" && !user.readOnly) {
    const today = plansFor(user).filter((p) => p.day === checkInDay(now));
    for (const site of sitesFor(user).filter((s) => s.status === "active")) {
      const plans = today.filter((p) => p.projectId === site.id);
      if (plans.length === 0) lines.push({ key: site.id, href: `/pre-task-plans/new?project=${site.id}`, title: "No pre-task plan yet today", sub: `${site.shortName} · start it with the crew`, hot: true });
      for (const p of plans.filter((x) => x.status === "signing" && !toSign.includes(x))) {
        const n = signedCount(p.signoffs);
        lines.push({ key: p.id, href: `/pre-task-plans/${p.id}`, title: n === p.signoffs.length ? "Pre-task plan signed: submit it" : `Pre-task plan: ${n} of ${p.signoffs.length} signed`, sub: `${site.shortName} · ${p.task}`, hot: false });
      }
    }
  }
  if (lines.length === 0) return null;
  return (
    <section aria-label="To sign" className="flex flex-col gap-2">
      {lines.map((l) => (
        <Link key={l.key} href={l.href} className="wk-card flex items-center gap-3 p-4 transition-colors hover:border-brand/40">
          <span className="wk-icon" style={l.hot ? { color: "var(--status-warning)", background: "color-mix(in srgb, var(--status-warning) 13%, var(--surface))" } : undefined}>
            <IconFileCheck width={19} height={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{l.title}</span>
            <span className="block truncate text-[13px] text-body">{l.sub}</span>
          </span>
          <IconChevronRight width={18} height={18} className="shrink-0 text-muted" />
        </Link>
      ))}
    </section>
  );
}
