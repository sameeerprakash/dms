import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
  type OnNodesChange,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlertTriangle, CheckCircle2, CircleDot, Lock, Plus, Trash2, Workflow } from "lucide-react";
import { Link } from "react-router";
import { ApiError, errorMessage } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useAction, useGraph } from "@/lib/queries";
import { cn } from "@/lib/cn";
import { Page, PageHeader } from "@/components/layout/Page";
import { Badge, Button, EmptyState, ErrorState, Modal, Panel, Select, Skeleton } from "@/components/ui";
import { DeadlineLabel, SubjectDot } from "@/components/task/TaskParts";
import { useToast } from "@/components/ui";
import type { GraphData, Task } from "@/types/domain";

type NodeState = "completed" | "ready" | "blocked" | "overdue";
type TaskNodeData = { task: Task; state: NodeState; inCycle: boolean; selected: boolean };
type TaskNode = Node<TaskNodeData, "task">;

const COLUMN = 280;
const ROW = 104;

function nodeState(task: Task): NodeState {
  if (task.status === "completed") return "completed";
  if (task.is_blocked) return "blocked";
  if (task.is_overdue) return "overdue";
  return "ready";
}

const STATE_STYLE: Record<NodeState, { ring: string; label: string; icon: typeof CheckCircle2; tone: string }> = {
  completed: { ring: "border-ok/40", label: "Done", icon: CheckCircle2, tone: "text-ok" },
  ready: { ring: "border-now/45", label: "Ready", icon: CircleDot, tone: "text-now" },
  blocked: { ring: "border-line-strong border-dashed", label: "Waiting", icon: Lock, tone: "text-warn" },
  overdue: { ring: "border-danger/60", label: "Overdue", icon: AlertTriangle, tone: "text-danger" },
};

const TaskNodeView = memo(function TaskNodeView({ data }: NodeProps<TaskNode>) {
  const { task, state, inCycle, selected } = data;
  const style = STATE_STYLE[state];
  const Icon = style.icon;
  return (
    <div
      className={cn(
        "w-[220px] rounded-[14px] border bg-raised px-3.5 py-3 text-left shadow-lift transition-[box-shadow,border-color,opacity] duration-300",
        style.ring,
        selected && "ring-2 ring-now/70",
        inCycle && "border-danger ring-2 ring-danger/60",
        state === "completed" && "opacity-70",
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-2.5 !border-2 !border-raised !bg-ink-faint" />
      <div className="flex items-start gap-2">
        <Icon className={cn("mt-0.5 size-3.5 shrink-0", style.tone)} aria-hidden />
        <p className={cn("line-clamp-2 text-[13px] leading-snug", state === "completed" && "line-through decoration-ink-faint")}>{task.title}</p>
      </div>
      <div className="mt-1.5 flex items-center gap-2 pl-5.5 text-[11px] text-ink-faint">
        {task.subject && <SubjectDot color={task.subject.color} />}
        <DeadlineLabel deadline={task.deadline} completed={state === "completed"} className="text-[11px]" />
      </div>
      <span className="sr-only">{style.label}</span>
      <Handle type="source" position={Position.Right} className="!size-2.5 !border-2 !border-raised !bg-ink-faint" />
    </div>
  );
});

const nodeTypes = { task: TaskNodeView };

function layout(graph: GraphData): Record<number, { x: number; y: number }> {
  const byLevel = new Map<number, GraphData["nodes"]>();
  for (const node of graph.nodes) byLevel.set(node.level, [...(byLevel.get(node.level) ?? []), node]);
  const order = new Map(graph.topological_order.map((id, i) => [id, i]));
  const positions: Record<number, { x: number; y: number }> = {};
  const tallest = Math.max(1, ...[...byLevel.values()].map((n) => n.length));
  for (const [level, nodes] of byLevel) {
    nodes.sort((a, b) => (order.get(a.task.id) ?? 0) - (order.get(b.task.id) ?? 0));
    const offset = ((tallest - nodes.length) * ROW) / 2;
    nodes.forEach((n, i) => (positions[n.task.id] = { x: level * COLUMN, y: offset + i * ROW }));
  }
  return positions;
}

export function DependenciesPage() {
  const graph = useGraph();
  return (
    <Page width="wide">
      <PageHeader title="Dependencies" description="What has to happen before what. Drag from a task’s right edge to another task to link them." />
      {graph.isPending ? (
        <Skeleton className="h-[520px] rounded-card" />
      ) : graph.error ? (
        <ErrorState message={errorMessage(graph.error)} onRetry={() => void graph.refetch()} />
      ) : graph.data.nodes.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="No tasks to connect yet"
          description="Add a few tasks first, then link the ones that must happen in order, e.g. “Finish lab 3” before “Lab record”."
          action={<Link to="/tasks?new=1" className="pressable inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">Add a task</Link>}
        />
      ) : (
        <DependencyMap graph={graph.data} />
      )}
    </Page>
  );
}

function DependencyMap({ graph }: { graph: GraphData }) {
  const toast = useToast();
  const tasks = useMemo(() => new Map(graph.nodes.map((n) => [n.task.id, n.task])), [graph]);
  const [selectedTask, setSelectedTask] = useState<number | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<{ source: number; target: number } | null>(null);
  const [cycle, setCycle] = useState<number[]>([]);
  const [adding, setAdding] = useState(false);
  // React Flow measures nodes and reports drags through onNodesChange; keep its full node state
  // (position + measured size) and rebuild only the data when the graph or selection changes.
  const [flowNodes, setFlowNodes] = useState<TaskNode[]>([]);

  useEffect(() => {
    if (!cycle.length) return;
    const id = window.setTimeout(() => setCycle([]), 6000);
    return () => window.clearTimeout(id);
  }, [cycle]);

  const add = useAction(({ source, target }: { source: number; target: number }) => endpoints.addDependency(target, source), {
    success: "Dependency added",
    silentError: (e) => e instanceof ApiError && e.code === "dependency_cycle",
  });
  const remove = useAction(({ source, target }: { source: number; target: number }) => endpoints.removeDependency(target, source), {
    success: "Dependency removed",
  });

  const connect = useCallback(
    (source: number, target: number) => {
      add.mutate(
        { source, target },
        {
          onError: (e) => {
            if (e instanceof ApiError && e.code === "dependency_cycle") {
              setCycle(Array.isArray(e.extra.cycle) ? (e.extra.cycle as number[]) : []);
              toast.error("That would create a loop", e.message);
            }
          },
        },
      );
    },
    [add, toast],
  );

  const redundant = useMemo(() => new Set(graph.redundant_edges.map((e) => `${e.source}-${e.target}`)), [graph]);

  const cycleKey = cycle.join(",");
  useEffect(() => {
    const computed = layout(graph);
    const inCycle = new Set(cycleKey ? cycleKey.split(",").map(Number) : []);
    setFlowNodes((current) => {
      const previous = new Map(current.map((n) => [n.id, n]));
      return graph.nodes.map((n) => {
        const id = String(n.task.id);
        const old = previous.get(id);
        return {
          ...(old ?? {}),
          id,
          type: "task" as const,
          position: old?.position ?? computed[n.task.id] ?? { x: 0, y: 0 },
          data: { task: n.task, state: nodeState(n.task), inCycle: inCycle.has(n.task.id), selected: selectedTask === n.task.id },
        };
      });
    });
  }, [graph, selectedTask, cycleKey]);
  const edges: Edge[] = graph.edges.map((e) => {
    const key = `${e.source}-${e.target}`;
    const done = tasks.get(e.source)?.status === "completed";
    const isSelected = selectedEdge?.source === e.source && selectedEdge.target === e.target;
    const stroke = isSelected ? "var(--color-accent)" : done ? "var(--color-ok)" : "var(--color-line-strong)";
    return {
      id: key,
      source: String(e.source),
      target: String(e.target),
      animated: !done && tasks.get(e.target)?.status !== "completed" && isSelected,
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
      style: { stroke, strokeWidth: isSelected ? 2 : 1.5, strokeDasharray: redundant.has(key) ? "5 4" : undefined },
      focusable: true,
      ariaLabel: `${tasks.get(e.source)?.title} before ${tasks.get(e.target)?.title}`,
    };
  });

  const onNodesChange: OnNodesChange<TaskNode> = (changes) => setFlowNodes((current) => changes.applyTo(current));

  const selected = selectedTask !== null ? tasks.get(selectedTask) : undefined;
  const edge = selectedEdge ? { from: tasks.get(selectedEdge.source), to: tasks.get(selectedEdge.target) } : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted" aria-label="Legend">
            {(Object.keys(STATE_STYLE) as NodeState[]).map((s) => {
              const Icon = STATE_STYLE[s].icon;
              return (
                <li key={s} className="flex items-center gap-1.5">
                  <Icon className={cn("size-3.5", STATE_STYLE[s].tone)} aria-hidden />
                  {STATE_STYLE[s].label}
                </li>
              );
            })}
            <li className="flex items-center gap-1.5">
              <span className="w-5 border-t border-dashed border-ink-faint" aria-hidden /> Redundant link
            </li>
          </ul>
          <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
            Add dependency
          </Button>
        </div>
        <div className="h-[560px] animate-rise-in overflow-hidden rounded-card bg-surface" aria-label="Dependency map">
          <ReactFlow<TaskNode, Edge>
            nodes={flowNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            className="lockin-flow"
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
            minZoom={0.3}
            maxZoom={1.5}
            deleteKeyCode={null}
            onNodesChange={onNodesChange}
            onConnect={(c: Connection) => c.source && c.target && c.source !== c.target && connect(Number(c.source), Number(c.target))}
            onNodeClick={(_, n) => {
              setSelectedTask(Number(n.id));
              setSelectedEdge(null);
            }}
            onEdgeClick={(_, e) => {
              setSelectedEdge({ source: Number(e.source), target: Number(e.target) });
              setSelectedTask(null);
            }}
            onPaneClick={() => {
              setSelectedTask(null);
              setSelectedEdge(null);
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--color-line)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        {graph.edges.length === 0 && (
          <p className="mt-3 text-sm text-ink-faint">No links yet. Drag from the dot on a task’s right edge to the task that depends on it, or use “Add dependency”.</p>
        )}
      </div>

      <aside className="space-y-4">
        {edge?.from && edge.to ? (
          <Panel title="Selected link">
            <p className="text-sm">
              <span className="font-medium">{edge.from.title}</span> <span className="text-ink-faint">must be done before</span> <span className="font-medium">{edge.to.title}</span>
            </p>
            {redundant.has(`${selectedEdge!.source}-${selectedEdge!.target}`) && (
              <p className="mt-2 text-xs text-ink-faint">This link is already implied by a longer chain, so removing it changes nothing about the order.</p>
            )}
            <Button
              className="mt-3"
              size="sm"
              variant="danger"
              icon={Trash2}
              loading={remove.isPending}
              onClick={() => remove.mutate(selectedEdge!, { onSuccess: () => setSelectedEdge(null) })}
            >
              Remove link
            </Button>
          </Panel>
        ) : selected ? (
          <TaskDetails task={selected} tasks={tasks} />
        ) : null}

        {graph.cycle && (
          <Panel title="Loop detected">
            <p className="text-sm text-danger">{graph.cycle.map((id) => tasks.get(id)?.title).join(" → ")}</p>
          </Panel>
        )}

        <Panel title="Study order" description="A topological sort: every task comes after everything it depends on.">
          <ol className="space-y-1 text-sm">
            {graph.topological_order.map((id, i) => {
              const t = tasks.get(id);
              if (!t) return null;
              return (
                <li key={id} className="flex gap-2">
                  <span className="w-5 shrink-0 text-right text-xs text-ink-faint tabular-nums">{i + 1}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTask(id)}
                    className={cn("min-w-0 truncate text-left hover:text-accent", t.status === "completed" && "text-ink-faint line-through")}
                  >
                    {t.title}
                  </button>
                </li>
              );
            })}
          </ol>
        </Panel>

        {(graph.deadline_conflicts.length > 0 || graph.redundant_edges.length > 0) && (
          <Panel title="Worth a look">
            <ul className="space-y-2 text-sm">
              {graph.deadline_conflicts.map((c) => (
                <li key={`${c.prerequisite_id}-${c.dependent_id}`} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                  <span className="text-ink-muted">{c.message}</span>
                </li>
              ))}
              {graph.redundant_edges.map((e) => (
                <li key={`${e.source}-${e.target}`} className="flex gap-2 text-ink-muted">
                  <span className="mt-2 w-4 shrink-0 border-t border-dashed border-ink-faint" aria-hidden />
                  <span>
                    “{tasks.get(e.source)?.title}” → “{tasks.get(e.target)?.title}” is implied by another chain (transitive reduction).
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </aside>

      {adding && <AddDependencyModal graph={graph} onClose={() => setAdding(false)} onAdd={(s, t) => { connect(s, t); setAdding(false); }} />}
    </div>
  );
}

function TaskDetails({ task, tasks }: { task: Task; tasks: Map<number, Task> }) {
  const state = nodeState(task);
  const list = (ids: number[]) =>
    ids.length === 0 ? (
      <p className="text-xs text-ink-faint">None</p>
    ) : (
      <ul className="space-y-1">
        {ids.map((id) => {
          const t = tasks.get(id);
          return t ? (
            <li key={id} className="flex items-center gap-2 text-sm">
              {t.status === "completed" ? <CheckCircle2 className="size-3.5 text-ok" aria-hidden /> : <CircleDot className="size-3.5 text-ink-faint" aria-hidden />}
              <span className={cn("truncate", t.status === "completed" && "text-ink-faint")}>{t.title}</span>
            </li>
          ) : null;
        })}
      </ul>
    );
  return (
    <Panel title={task.title}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone={state === "completed" ? "ok" : state === "blocked" ? "warn" : state === "overdue" ? "danger" : "accent"}>{STATE_STYLE[state].label}</Badge>
        <DeadlineLabel deadline={task.deadline} completed={state === "completed"} />
      </div>
      <h3 className="mb-1 text-xs font-medium text-ink-faint">Needs first</h3>
      {list(task.prerequisite_ids)}
      <h3 className="mt-3 mb-1 text-xs font-medium text-ink-faint">Unlocks</h3>
      {list(task.dependent_ids)}
    </Panel>
  );
}

function AddDependencyModal({ graph, onClose, onAdd }: { graph: GraphData; onClose: () => void; onAdd: (source: number, target: number) => void }) {
  const sorted = [...graph.nodes].sort((a, b) => a.task.title.localeCompare(b.task.title));
  const [first, setFirst] = useState("");
  const [then, setThen] = useState("");
  const exists = graph.edges.some((e) => String(e.source) === first && String(e.target) === then);
  const problem = first && then && first === then ? "Pick two different tasks." : exists ? "That link already exists." : null;
  return (
    <Modal
      open
      onClose={onClose}
      title="Add dependency"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!first || !then || Boolean(problem)} onClick={() => onAdd(Number(first), Number(then))}>
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Select label="This task" value={first} onChange={(e) => setFirst(e.target.value)}>
          <option value="">Choose a task</option>
          {sorted.map((n) => (
            <option key={n.task.id} value={n.task.id}>
              {n.task.title}
            </option>
          ))}
        </Select>
        <Select label="must be done before" value={then} onChange={(e) => setThen(e.target.value)} error={problem ?? undefined}>
          <option value="">Choose a task</option>
          {sorted.map((n) => (
            <option key={n.task.id} value={n.task.id}>
              {n.task.title}
            </option>
          ))}
        </Select>
        <p className="text-xs text-ink-faint">Links that would create a loop are refused: the server runs a cycle check on the graph first.</p>
      </div>
    </Modal>
  );
}
