import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal";
import { getCapabilities } from "@/lib/authz";
import { sitesFor } from "@/lib/scope";
import { supervisorToday, type CrewToday } from "@/lib/supervisor-summary";
import { nowMs } from "@/lib/time";
import { CheckInCard } from "@/components/supervisor/check-in-card";
import { Avatar } from "@/components/ui/avatar";
import { IconCheck, IconPhone } from "@/components/ui/icons";

type Tab = "waiting" | "missing" | "approved";

/**
 * Today's check-ins for a supervisor's sites (docs/daily-check-in.md, "to build"):
 * waiting for a decision, not checked in yet (the list that matters), and approved.
 */
export default async function CheckInsPage({ searchParams }: { searchParams: Promise<{ tab?: string; site?: string }> }) {
  const user = await getCurrentUser();
  if (!getCapabilities(user).canReviewCheckIns || user.readOnly) redirect("/dashboard");
  const sp = await searchParams;
  const all = sitesFor(user).filter((p) => p.status === "active");
  const site = all.find((s) => s.id === sp.site);
  const sites = site ? [site] : all;
  const now = nowMs();
  const t = supervisorToday(user, sites, now);
  const tab: Tab = sp.tab === "missing" || sp.tab === "approved" ? sp.tab : "waiting";
  const q = (next: Partial<{ tab: Tab; site: string }>) => {
    const p = new URLSearchParams();
    const nt = next.tab ?? tab;
    const ns = "site" in next ? next.site : site?.id;
    if (nt !== "waiting") p.set("tab", nt);
    if (ns) p.set("site", ns);
    const s = p.toString();
    return `/check-ins${s ? `?${s}` : ""}`;
  };

  const tabs: { id: Tab; label: string; n: number }[] = [
    { id: "waiting", label: "Waiting for you", n: t.waiting.length },
    { id: "missing", label: "Not checked in", n: t.notIn.length },
    { id: "approved", label: "Approved", n: t.approved.length },
  ];
  const checkedIn = t.waiting.length + t.approved.length;
  const longDate = new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-5 sm:gap-6">
      <header className="flex flex-col gap-1.5">
        <span className="eyebrow">{longDate} · PPE check-ins</span>
        <h1 className="disp text-[32px] leading-tight sm:text-[36px]">Check-ins</h1>
        <p className="text-[15px] text-body">
          {checkedIn} of {t.crew.length} crew checked in
          {t.waiting.length ? `, ${t.waiting.length} waiting for you` : ""}
          {t.notIn.length ? `. ${t.notIn.length} not in yet.` : "."}
        </p>
      </header>

      {all.length > 1 && (
        <nav aria-label="Site" className="flex flex-wrap gap-2">
          <Link href={q({ site: undefined })} aria-current={!site ? "page" : undefined} className="ds-chip">
            All sites
          </Link>
          {all.map((s) => (
            <Link key={s.id} href={q({ site: s.id })} aria-current={site?.id === s.id ? "page" : undefined} className="ds-chip">
              {s.shortName}
            </Link>
          ))}
        </nav>
      )}

      <section className="wk-card min-w-0 overflow-hidden">
        <nav aria-label="Check-in status" className="flex gap-1 overflow-x-auto border-b border-border px-2 sm:px-3">
          {tabs.map((x) => {
            const on = x.id === tab;
            return (
              <Link
                key={x.id}
                href={q({ tab: x.id })}
                aria-current={on ? "page" : undefined}
                className={`relative flex min-h-12 shrink-0 items-center gap-2 px-3 text-sm font-semibold ${on ? "text-foreground" : "text-body hover:text-foreground"}`}
              >
                {x.label}
                <span className={`rounded-full px-2 text-xs leading-5 tabular-nums ${on ? "bg-brand text-surface" : "bg-surface-muted text-body"}`}>{x.n}</span>
                {on && <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 sm:p-5">
          {tab === "missing" ? (
            t.notIn.length === 0 ? (
              <Empty text="Everyone on your crew has checked in today." />
            ) : (
              <ul className="divide-y divide-border">
                {t.notIn.map((c) => (
                  <MissingRow key={c.user.id} c={c} />
                ))}
              </ul>
            )
          ) : (
            (() => {
              const list = tab === "waiting" ? t.waiting : t.approved;
              if (list.length === 0) return <Empty text={tab === "waiting" ? "Nothing waiting. New check-ins appear here as your crew arrives." : "No approved check-ins yet today."} />;
              return (
                <div className="grid gap-4 xl:grid-cols-2">
                  {list.map((c) => (
                    <CheckInCard key={c.checkIn!.id} checkIn={c.checkIn!} worker={c.user} site={c.site} now={now} />
                  ))}
                </div>
              );
            })()
          )}
        </div>
      </section>
    </div>
  );
}

function MissingRow({ c }: { c: CrewToday }) {
  const rejected = c.checkIn?.status === "rejected";
  return (
    <li className="flex items-center gap-3 py-3">
      <Avatar person={c.user} size={38} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium">
          {c.user.firstName} {c.user.lastName}
        </span>
        <span className="truncate text-[13px] text-body">
          {rejected ? <span className="font-medium tone-critical">Sent back · waiting for a new photo</span> : `${c.user.title} · ${c.site.shortName}`}
        </span>
      </span>
      {c.user.phone && (
        <a
          href={`tel:${c.user.phone.replace(/[^\d+]/g, "")}`}
          aria-label={`Call ${c.user.firstName}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border tone-good hover:bg-surface-muted"
        >
          <IconPhone width={16} height={16} strokeWidth={2} />
        </a>
      )}
    </li>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="wk-icon" style={{ color: "var(--status-good)", background: "color-mix(in srgb, var(--status-good) 13%, var(--surface))" }}>
        <IconCheck width={20} height={20} strokeWidth={2.4} />
      </span>
      <p className="max-w-xs text-sm text-body">{text}</p>
    </div>
  );
}

export const metadata = { title: "Check-ins" };
