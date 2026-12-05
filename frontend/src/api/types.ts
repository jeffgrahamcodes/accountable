/* Types for every API reply. Field names are the API's snake_case. Dates are
   YYYY-MM-DD; times are ISO 8601 in UTC with a Z. People are given by name: their
   display name, or their email when they have none. */

export type StageKey = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
export type OpenStageKey = 'new' | 'qualified' | 'proposal' | 'negotiation';
export type Status = 'lead' | 'qualified' | 'customer';
export type ActivityType = 'note' | 'call' | 'email';
export type FollowUpState = 'overdue' | 'due' | 'later' | 'done' | null;

export const STAGE_KEYS: StageKey[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export const OPEN_STAGES: OpenStageKey[] = ['new', 'qualified', 'proposal', 'negotiation'];
export const STATUSES: Status[] = ['lead', 'qualified', 'customer'];
export const ACTIVITY_TYPES: ActivityType[] = ['note', 'call', 'email'];

export function isOpenStage(stage: StageKey): stage is OpenStageKey {
  return stage !== 'won' && stage !== 'lost';
}

export interface StageInfo {
  key: StageKey;
  label: string;
  probability: number;
  open: boolean;
}

export interface Meta {
  today: string;
  now: string;
  stages: StageInfo[];
}

export interface Organization {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  deal_count: number;
  open_deal_count: number;
  open_value: number;
}

export interface Contact {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name: string | null;
  status: Status;
  deal_count: number;
  activity_count: number;
}

export interface Deal {
  id: number;
  name: string;
  organization_id: number;
  organization_name: string;
  contact_id: number | null;
  contact_name: string | null;
  stage: StageKey;
  value: number;
  probability: number;
  close_date: string;
  position: number;
  expected_revenue: number;
  late: boolean;
}

/** Who added a single record and who last changed it (decision 9). Null for the
    sample data, and changed_by is null until someone changes the record. */
export interface Who {
  added_by: string | null;
  changed_by: string | null;
}

export interface OrganizationDetail extends Organization, Who {
  expected_revenue: number;
  won_value_12m: number;
  contacts: Contact[];
  deals: Deal[];
}

export interface ContactDetail extends Contact, Who {
  deals: Deal[];
}

export interface DealDetail extends Deal, Who {
  activity_count: number;
  stage_change_count: number;
}

export interface Activity {
  id: number;
  type: ActivityType;
  contact_id: number | null;
  deal_id: number | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done: boolean;
  follow_up_state: FollowUpState;
}

export interface RecordRef {
  kind: 'contact' | 'deal';
  id: number;
  name: string;
}

export interface ActivityEntry {
  key: string;
  kind: 'activity';
  id: number;
  at: string;
  type: ActivityType;
  description: string;
  follow_up_date: string | null;
  done: boolean;
  follow_up_state: FollowUpState;
  record: RecordRef;
  /** Who logged it, or null for the sample data. */
  by: string | null;
}

export interface StageEntry {
  key: string;
  kind: 'stage_change';
  id: number;
  at: string;
  from_stage: StageKey;
  to_stage: StageKey;
  record: RecordRef;
  /** Who moved the deal, or null for the sample data. */
  by: string | null;
}

export type TimelineEntry = ActivityEntry | StageEntry;

export type Columns = Record<StageKey, Deal[]>;

export interface Pipeline {
  closed_since: string;
  columns: Columns;
}

export interface FollowUp {
  id: number;
  type: ActivityType;
  description: string;
  follow_up_date: string;
  record: RecordRef;
}

export interface Dashboard {
  today: string;
  summary: { overdue: number; due: number };
  open_pipeline: { value: number; count: number };
  expected_revenue: number;
  won_this_month: { value: number; count: number };
  win_rate: { won: number; closed: number; percent: number | null };
  months: { month: string; current: boolean; revenue: number; won: number; lost: number }[];
  funnel: { stage: StageKey; count: number; value: number }[];
  open_by_stage: { stage: OpenStageKey; count: number; value: number; expected: number }[];
  follow_ups: { overdue: FollowUp[]; today: FollowUp[]; next: FollowUp[] };
  recent: TimelineEntry[];
}

export interface OrganizationInput {
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
}

export interface ContactInput {
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  status: Status;
}

export interface DealInput {
  name: string;
  organization_id: number;
  contact_id: number | null;
  stage: StageKey;
  value: number;
  probability: number;
  close_date: string;
}

export interface ActivityInput {
  type: ActivityType;
  contact_id?: number | null;
  deal_id?: number | null;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  done?: boolean;
}
