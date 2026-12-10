export interface LabTask {
  id: number;
  title: string;
  deadline: string;
  status: string;
  completed: boolean;
  priority: number;
  difficulty: number;
  remaining_hours: number;
  estimated_hours: number;
  prerequisites: number[];
  subject: string | null;
  subject_id: number | null;
  category: string;
}

export interface LabTopic {
  id: number;
  name: string;
  parent_id: number | null;
  children: LabTopic[];
}

export interface Workspace {
  tasks: LabTask[];
  subjects: { id: number; name: string; topics: LabTopic[]; task_ids: number[] }[];
  semester: string | null;
}

/** Short, unique vertex labels for tasks: T1, T2, … in deadline order. */
export function taskLabels(tasks: LabTask[]): Map<number, string> {
  return new Map(tasks.map((t, i) => [t.id, `T${i + 1}`]));
}
