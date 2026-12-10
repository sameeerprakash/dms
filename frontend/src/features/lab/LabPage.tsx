import { cn } from "@/lib/cn";
import { usePersistentState } from "@/hooks/usePersistentState";
import { Page, PageHeader } from "@/components/layout/Page";
import { UnitApplications } from "./UnitApplications";
import { UnitCounting } from "./UnitCounting";
import { UnitGraphs } from "./UnitGraphs";
import { UnitLogic } from "./UnitLogic";
import { UnitRelations } from "./UnitRelations";

const UNITS = [
  { id: "1", label: "Unit I", numeral: "I", title: "Logic", body: UnitLogic, topics: ["Truth tables", "Implication", "Predicates"] },
  { id: "2", label: "Unit II", numeral: "II", title: "Relations", body: UnitRelations, topics: ["Properties", "Digraphs", "Warshall"] },
  { id: "3", label: "Unit III", numeral: "III", title: "Counting", body: UnitCounting, topics: ["P(n,r) · C(n,r)", "Valid orders", "Binomial", "Pigeonhole"] },
  { id: "4", label: "Unit IV", numeral: "IV", title: "Graphs", body: UnitGraphs, topics: ["Matrix · list", "BFS · DFS", "Euler · Hamilton", "Colouring"] },
  { id: "5", label: "Unit V", numeral: "V", title: "Applications", body: UnitApplications, topics: ["Critical path", "Trees", "Assignment", "Study groups"] },
] as const;

export function LabPage() {
  const [unit, setUnit] = usePersistentState<string>("lockin.lab.unit", "1");
  const current = UNITS.find((u) => u.id === unit) ?? UNITS[0];
  const Body = current.body;
  return (
    <Page width="wide">
      <PageHeader
        title="DMS Lab"
        description="The discrete mathematics inside lockin., running live on real inputs — including your own tasks. Every result comes from the backend’s Python algorithms."
      />
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Units" className="min-w-0 lg:sticky lg:top-10 lg:self-start">
          <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
            {UNITS.map((u) => {
              const active = u.id === current.id;
              return (
                <li key={u.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={active ? "page" : undefined}
                    aria-label={`${u.label}: ${u.title}`}
                    onClick={() => {
                      setUnit(u.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={cn(
                      "pressable flex w-full items-center gap-3.5 rounded-full px-4 py-2 text-left lg:items-start lg:rounded-[14px] lg:px-3.5 lg:py-3",
                      active ? "bg-ink/[0.07]" : "hover:bg-ink/[0.035]",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "text-display hidden w-9 shrink-0 text-[24px] font-medium transition-colors duration-300 lg:block",
                        active ? "text-now" : "text-ink-faint",
                      )}
                    >
                      {u.numeral}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block text-[15px] font-medium transition-colors duration-300", active ? "text-ink" : "text-ink-muted")}>{u.title}</span>
                      <span className="mt-0.5 hidden text-[12px] leading-snug text-ink-faint lg:block">{u.topics.join(" · ")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <div key={current.id} className="min-w-0">
          <Body />
        </div>
      </div>
    </Page>
  );
}
