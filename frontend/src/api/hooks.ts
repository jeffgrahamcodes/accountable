/* TanStack Query hooks: one per endpoint and one per change.

   Every successful change marks every query stale (api/queryClient.ts), apart
   from the deleted record's own queries, which would only fail now. Marking a
   follow-up done, on the dashboard or in a timeline, is instant: the screen
   changes at once and is put back if the save fails. Moving a card works the
   same way, in pipeline/useBoardMove.ts. */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from './client';
import type {
  Activity,
  ActivityInput,
  Contact,
  ContactDetail,
  ContactInput,
  Dashboard,
  Deal,
  DealDetail,
  DealInput,
  FollowUp,
  Meta,
  Organization,
  OrganizationDetail,
  OrganizationInput,
  Pipeline,
  TimelineEntry,
} from './types';

export type RecordKind = 'organization' | 'contact' | 'deal';

const plural = { organization: 'organizations', contact: 'contacts', deal: 'deals' } as const;

export const keys = {
  meta: ['meta'] as const,
  list: (kind: RecordKind) => [plural[kind]] as const,
  record: (kind: RecordKind, id: number) => [plural[kind], id] as const,
  timeline: (kind: RecordKind, id: number) => [plural[kind], id, 'timeline'] as const,
  pipeline: ['pipeline'] as const,
  dashboard: ['dashboard'] as const,
};

// ---------- Reading ----------

export function useMeta() {
  return useQuery({ queryKey: keys.meta, queryFn: () => api.get<Meta>('/meta'), staleTime: 60_000 });
}

export function useOrganizations() {
  return useQuery({ queryKey: keys.list('organization'), queryFn: () => api.get<Organization[]>('/organizations') });
}

export function useContacts() {
  return useQuery({ queryKey: keys.list('contact'), queryFn: () => api.get<Contact[]>('/contacts') });
}

export function useDeals() {
  return useQuery({ queryKey: keys.list('deal'), queryFn: () => api.get<Deal[]>('/deals') });
}

export function useOrganization(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.record('organization', id),
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
    enabled,
  });
}

export function useContact(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.record('contact', id),
    queryFn: () => api.get<ContactDetail>(`/contacts/${id}`),
    enabled,
  });
}

export function useDeal(id: number, enabled = true) {
  return useQuery({
    queryKey: keys.record('deal', id),
    queryFn: () => api.get<DealDetail>(`/deals/${id}`),
    enabled,
  });
}

export function useTimeline(kind: RecordKind, id: number, enabled = true) {
  return useQuery({
    queryKey: keys.timeline(kind, id),
    queryFn: () => api.get<TimelineEntry[]>(`/${plural[kind]}/${id}/timeline`),
    enabled,
  });
}

export function usePipeline() {
  return useQuery({ queryKey: keys.pipeline, queryFn: () => api.get<Pipeline>('/pipeline') });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>('/dashboard') });
}

// ---------- Changes ----------

export function useSaveOrganization(id?: number) {
  return useMutation({
    mutationFn: (input: OrganizationInput) =>
      id
        ? api.patch<OrganizationDetail>(`/organizations/${id}`, input)
        : api.post<OrganizationDetail>('/organizations', input),
  });
}

export function useSaveContact(id?: number) {
  return useMutation({
    mutationFn: (input: ContactInput) =>
      id ? api.patch<ContactDetail>(`/contacts/${id}`, input) : api.post<ContactDetail>('/contacts', input),
  });
}

export function useSaveDeal(id?: number) {
  return useMutation({
    mutationFn: (input: DealInput) =>
      id ? api.patch<DealDetail>(`/deals/${id}`, input) : api.post<DealDetail>('/deals', input),
  });
}

export function useDeleteRecord(kind: RecordKind, id: number) {
  return useMutation({
    mutationFn: () => api.delete(`/${plural[kind]}/${id}`),
    meta: { deletes: keys.record(kind, id) },
  });
}

export function useLogActivity() {
  return useMutation({ mutationFn: (input: ActivityInput) => api.post<Activity>('/activities', input) });
}

export function useUpdateActivity() {
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<ActivityInput> }) =>
      api.patch<Activity>(`/activities/${id}`, patch),
  });
}

export function useDeleteActivity() {
  return useMutation({ mutationFn: (id: number) => api.delete(`/activities/${id}`) });
}

const FOLLOW_UP_DONE = ['follow-up-done'];

type FollowUpGroups = Dashboard['follow_ups'];
type FollowUpGroup = keyof FollowUpGroups;

function withFollowUps(dashboard: Dashboard, follow_ups: FollowUpGroups): Dashboard {
  return {
    ...dashboard,
    follow_ups,
    summary: { overdue: follow_ups.overdue.length, due: follow_ups.today.length + follow_ups.next.length },
  };
}

export function withoutFollowUp(dashboard: Dashboard, id: number): Dashboard {
  const { overdue, today, next } = dashboard.follow_ups;
  return withFollowUps(dashboard, {
    overdue: overdue.filter((f) => f.id !== id),
    today: today.filter((f) => f.id !== id),
    next: next.filter((f) => f.id !== id),
  });
}

/** Where a follow-up sat on the dashboard: its group, and the ones below it. */
export interface FollowUpPlace {
  item: FollowUp;
  group: FollowUpGroup;
  below: number[];
}

export function followUpPlace(dashboard: Dashboard, id: number): FollowUpPlace | null {
  for (const group of ['overdue', 'today', 'next'] as const) {
    const list = dashboard.follow_ups[group];
    const index = list.findIndex((f) => f.id === id);
    if (index >= 0) return { item: list[index], group, below: list.slice(index + 1).map((f) => f.id) };
  }
  return null;
}

/** Put one follow-up back where it was, leaving every other change on screen. */
export function withFollowUpBack(dashboard: Dashboard, place: FollowUpPlace): Dashboard {
  const list = dashboard.follow_ups[place.group];
  if (list.some((f) => f.id === place.item.id)) return dashboard;
  const at = list.findIndex((f) => place.below.includes(f.id));
  const next = [...list];
  next.splice(at < 0 ? list.length : at, 0, place.item);
  return withFollowUps(dashboard, { ...dashboard.follow_ups, [place.group]: next });
}

/* Marking a follow-up done on the dashboard takes it off the list at once, and
   puts it back if the save fails. Only that one goes back: others marked done
   after it, which may still be waiting to be sent, stay off the list. Changes of
   this kind are sent one at a time, and the data is refetched only when none is
   still waiting. */
export function useMarkFollowUpDone() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: FOLLOW_UP_DONE,
    scope: { id: 'follow-up-done' },
    meta: { instant: true },
    mutationFn: (id: number) => api.patch<Activity>(`/activities/${id}`, { done: true }),
    onMutate: async (id: number) => {
      await client.cancelQueries({ queryKey: keys.dashboard });
      const previous = client.getQueryData<Dashboard>(keys.dashboard);
      const place = previous ? followUpPlace(previous, id) : null;
      client.setQueryData<Dashboard>(keys.dashboard, (d) => (d ? withoutFollowUp(d, id) : d));
      return { place };
    },
    onError: (error, _id, context) => {
      const place = context?.place;
      if (place) client.setQueryData<Dashboard>(keys.dashboard, (d) => (d ? withFollowUpBack(d, place) : d));
      toast.error(`Couldn't mark it done. ${errorMessage(error)}`);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: FOLLOW_UP_DONE }) === 1) void client.invalidateQueries();
    },
  });
}

/* Ticking or unticking a follow-up in a timeline shows at once, and goes back
   if the save fails: the checkbox shows the change being saved (the mutation's
   variables) until the timeline has been refetched with it. Changes to one
   follow-up are sent one at a time, in order. */
export function useToggleFollowUp(id: number) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: `follow-up-${id}` },
    // Refetched here, and waited for, rather than by the QueryClient's catch-all.
    meta: { instant: true },
    mutationFn: (done: boolean) => api.patch<Activity>(`/activities/${id}`, { done }),
    onSuccess: () => client.invalidateQueries(),
    onError: (error) => toast.error(`Couldn't save that. ${errorMessage(error)}`),
  });
}
