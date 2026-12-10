import { useMutation, useQuery, useQueryClient, QueryClient } from "@tanstack/react-query";
import { ApiError, errorMessage } from "./api";
import { endpoints, type TaskFilters } from "./endpoints";
import { useToast } from "@/components/ui";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Don't hammer a server that is down or a rule that will keep failing.
      retry: (count, error) => !(error instanceof ApiError && error.status > 0 && error.status < 500) && count < 1,
    },
  },
});

export const keys = {
  me: ["me"] as const,
  overview: ["overview"] as const,
  tasks: (filters: TaskFilters = {}) => ["tasks", filters] as const,
  subjects: ["subjects"] as const,
  classes: ["classes"] as const,
  topics: (id: number) => ["topics", id] as const,
  availability: ["availability"] as const,
  semesters: ["semesters"] as const,
  graph: ["graph"] as const,
  workload: ["workload"] as const,
  logs: (id: number) => ["logs", id] as const,
  sessions: (start: string, end: string) => ["sessions", start, end] as const,
};

export const useProfile = () => useQuery({ queryKey: keys.me, queryFn: endpoints.me, retry: false, staleTime: 60_000 });
export const useOverview = () => useQuery({ queryKey: keys.overview, queryFn: endpoints.overview });
export const useTasks = (filters: TaskFilters = {}) => useQuery({ queryKey: keys.tasks(filters), queryFn: () => endpoints.tasks(filters) });
export const useClasses = () => useQuery({ queryKey: keys.classes, queryFn: endpoints.classes, staleTime: 5 * 60_000 });
export const useSubjects = () => useQuery({ queryKey: keys.subjects, queryFn: endpoints.subjects });
export const useTopics = (id: number) => useQuery({ queryKey: keys.topics(id), queryFn: () => endpoints.topics(id) });
export const useAvailability = () => useQuery({ queryKey: keys.availability, queryFn: endpoints.availability });
export const useSemesters = () => useQuery({ queryKey: keys.semesters, queryFn: endpoints.semesters });
export const useGraph = () => useQuery({ queryKey: keys.graph, queryFn: endpoints.graph });
export const useWorkload = () => useQuery({ queryKey: keys.workload, queryFn: endpoints.workload });
export const useLogs = (id: number) => useQuery({ queryKey: keys.logs(id), queryFn: () => endpoints.logs(id) });
export const useSessions = (start: Date, end: Date) =>
  useQuery({ queryKey: keys.sessions(start.toISOString(), end.toISOString()), queryFn: () => endpoints.sessions(start, end) });

/**
 * A mutation that refreshes everything derived from student data afterwards. Almost every change
 * (a task, a dependency, a session) affects the overview, workload, graph and planner at once, so
 * invalidating the whole cache is both simplest and correct for a single-user app.
 */
export function useAction<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  options: { success?: string | ((result: TResult) => string); errorTitle?: string; silentError?: (error: unknown) => boolean } = {},
) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      if (options.success) toast.success(typeof options.success === "function" ? options.success(result) : options.success);
    },
    onError: (error) => {
      if (options.silentError?.(error)) return;
      toast.error(options.errorTitle ?? "That didn't work", errorMessage(error));
    },
    onSettled: () => client.invalidateQueries(),
  });
}
