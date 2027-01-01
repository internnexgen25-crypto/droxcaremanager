export type UserRole = "super_admin" | "admin" | "manager" | "team_lead" | "member";

export type ProjectStatus =
  | "not_started"
  | "planning"
  | "in_progress"
  | "active"
  | "on_hold"
  | "at_risk"
  | "completed"
  | "cancelled"
  | "archived";

export type TaskPriority = "low" | "medium" | "high" | "urgent";

export type TaskStatus =
  | "not_started"
  | "pending"
  | "in_progress"
  | "on_hold"
  | "under_review"
  | "completed"
  | "cancelled";

export type ApprovalStatus = "none" | "pending_review" | "approved" | "changes_requested";

export type FollowUpStatus = "scheduled" | "due" | "missed" | "completed" | "rescheduled";

export type NoteVisibility = "private" | "team";

export type CommentType =
  | "comment"
  | "progress_update"
  | "manager_feedback"
  | "employee_response"
  | "system";

export type NotificationType =
  | "task_assigned"
  | "deadline_approaching"
  | "task_overdue"
  | "follow_up_due"
  | "follow_up_missed"
  | "status_changed"
  | "new_comment"
  | "mention"
  | "task_completed"
  | "extension_requested"
  | "extension_reviewed"
  | "task_reassigned"
  | "task_approved";

export type ReminderType =
  | "on_deadline"
  | "1_day_before"
  | "2_days_before"
  | "3_days_before"
  | "custom";

export type ExtensionStatus = "pending" | "approved" | "rejected";

export interface NotificationPreferences {
  in_app: boolean;
  email: boolean;
  task_assigned: boolean;
  deadline_approaching: boolean;
  task_overdue: boolean;
  follow_up_due: boolean;
  follow_up_missed: boolean;
  status_changed: boolean;
  new_comment: boolean;
  mention: boolean;
  task_completed: boolean;
  extension_requested: boolean;
  task_reassigned: boolean;
  [key: string]: boolean;
}

export interface Department {
  id: string;
  name: string;
  description: string | null;
  head_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  designation: string | null;
  department_id: string | null;
  department?: Department | null;
  phone: string | null;
  timezone: string;
  is_active: boolean;
  weekly_capacity_hours: number;
  status_message?: string | null;
  last_seen_at?: string | null;
  presence_state?: "available" | "in_meeting" | "dnd";
  notification_preferences: NotificationPreferences;
  saved_filter_preferences: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  description: string | null;
  created_by: string | null;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string | null;
  color: string;
  status: ProjectStatus;
  priority?: TaskPriority;
  team_id?: string | null;
  owner_id: string | null;
  owner?: Profile | null;
  created_by?: string | null;
  creator?: Profile | null;
  department_id: string | null;
  department?: Department | null;
  start_date: string | null;
  due_date: string | null;
  actual_completed_at?: string | null;
  completion_percent?: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReferenceLink {
  label: string;
  url: string;
}

export interface RecurrenceRule {
  frequency: "daily" | "weekly" | "monthly";
  interval: number;
  next_run_at?: string;
}

export interface TaskAssignee {
  id: string;
  task_id: string;
  user_id: string;
  role: "owner" | "collaborator";
  assigned_by: string | null;
  assigned_at: string;
  user?: Profile;
}

export interface Task {
  id: string;
  task_code: string;
  title: string;
  description: string | null;
  project_id: string | null;
  project?: Project | null;
  category_id: string | null;
  category?: Category | null;
  parent_task_id: string | null;
  created_by: string;
  creator?: Profile | null;
  primary_assignee_id: string | null;
  primary_assignee?: Profile | null;
  start_date: string | null;
  deadline_date: string | null;
  deadline_time: string | null;
  deadline_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  progress_percent: number;
  estimated_hours: number | null;
  actual_hours: number | null;
  follow_up_date: string | null;
  reference_links: ReferenceLink[];
  is_recurring: boolean;
  recurrence_rule: RecurrenceRule | null;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  completed_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  assignees?: TaskAssignee[];
  subtasks?: Task[];
  internal_note?: string | null;
}

export interface TaskTemplate {
  id: string;
  name: string;
  title_template: string;
  description_template: string | null;
  default_priority: TaskPriority;
  default_estimated_hours: number | null;
  default_category_id: string | null;
  default_subtasks: { title: string }[];
  created_by: string | null;
  created_at: string;
}

export interface TaskDependency {
  id: string;
  task_id: string;
  depends_on_task_id: string;
  depends_on_task?: Pick<Task, "id" | "task_code" | "title" | "status" | "priority">;
  created_at: string;
}

export interface DeadlineExtensionRequest {
  id: string;
  task_id: string;
  requested_by: string;
  requester?: Profile;
  current_deadline_at: string | null;
  requested_deadline_date: string;
  requested_deadline_time: string | null;
  reason: string;
  status: ExtensionStatus;
  reviewed_by: string | null;
  reviewer?: Profile | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  author?: Profile;
  parent_comment_id: string | null;
  content: string;
  comment_type: CommentType;
  mentions: string[];
  attachments: { name: string; url: string; path: string }[];
  created_at: string;
  updated_at: string;
}

export interface TaskAttachment {
  id: string;
  task_id: string;
  uploaded_by: string;
  uploader?: Profile;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  storage_bucket: string;
  created_at: string;
  signed_url?: string;
}

export interface TaskActivityLog {
  id: string;
  task_id: string;
  actor_id: string | null;
  actor?: Profile | null;
  action: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  task?: Pick<Task, "id" | "task_code" | "title">;
}

export interface TaskDailyProgress {
  id: string;
  task_id: string;
  author_id: string;
  author?: Pick<Profile, "id" | "full_name"> | null;
  progress_date: string;
  work_done: string;
  progress_percent: number;
  hours_spent: number;
  blockers: string | null;
  next_step: string | null;
  created_at: string;
}

export interface FollowUp {
  id: string;
  task_id: string;
  task?: Pick<Task, "id" | "task_code" | "title" | "status" | "priority" | "deadline_at">;
  scheduled_by: string;
  scheduler?: Profile | null;
  assigned_to: string | null;
  assignee?: Profile | null;
  follow_up_at: string;
  instructions: string;
  employee_response: string | null;
  manager_notes: string | null;
  status: FollowUpStatus;
  rescheduled_from: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  created_by: string;
  author?: Profile | null;
  project_id: string | null;
  project?: Pick<Project, "id" | "code" | "name" | "color"> | null;
  task_id: string | null;
  task?: Pick<Task, "id" | "task_code" | "title"> | null;
  employee_id: string | null;
  employee?: Pick<Profile, "id" | "full_name" | "email"> | null;
  category: string;
  tags: string[];
  visibility: NoteVisibility;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  actor?: Profile | null;
  task_id: string | null;
  follow_up_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
  read_at: string | null;
  email_sent: boolean;
  created_at: string;
}

export interface ReminderSchedule {
  id: string;
  task_id: string;
  user_id: string;
  reminder_type: ReminderType;
  remind_at: string;
  is_sent: boolean;
  sent_at: string | null;
  channel: "in_app" | "email" | "both";
  created_at: string;
}

export interface SystemSettings {
  id: number;
  company_name: string;
  default_timezone: string;
  work_hours_start: string;
  work_hours_end: string;
  escalation_hours_overdue: number;
  stale_task_hours: number;
  email_notifications_enabled: boolean;
  updated_by?: string | null;
  updated_at: string;
}

export interface TaskInternalNote {
  task_id: string;
  content: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: "manager" | "member" | "viewer";
  added_by: string | null;
  assigned_at?: string;
  created_at: string;
  user?: Profile;
}

export interface FollowUpResponse {
  id: string;
  follow_up_id: string;
  author_id: string;
  author?: Profile;
  response_text: string;
  created_at: string;
}

export interface NotificationPreferencesRecord {
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  task_assigned: boolean;
  task_reassigned: boolean;
  deadline_approaching: boolean;
  task_overdue: boolean;
  follow_up_due: boolean;
  follow_up_missed: boolean;
  status_changed: boolean;
  new_comment: boolean;
  mention: boolean;
  task_completed: boolean;
  extension_requested: boolean;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor?: Profile | null;
  entity_type: string;
  entity_id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export type SalesStage = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";

export interface SalesLead {
  id: string;
  lead_code: string;
  company_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  deal_value: number;
  stage: SalesStage;
  source: string;
  owner_id: string | null;
  next_follow_up_at: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type MeetingProvider = "gmeet" | "zoom" | "teams" | "custom";
export type MeetingStatus = "scheduled" | "live" | "completed" | "cancelled";

export interface Meeting {
  id: string;
  title: string;
  description: string | null;
  provider: MeetingProvider;
  meeting_url: string | null;
  external_meeting_id: string | null;
  start_at: string;
  end_at: string;
  status: MeetingStatus;
  host_id: string;
  project_id: string | null;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
  cancellation_reason?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  name: string;
  description: string | null;
  color: string;
  leader_id: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: "leader" | "member";
  added_at: string;
}

export interface ProjectDailyProgress {
  id: string;
  project_id: string;
  author_id: string;
  progress_date: string;
  work_completed: string;
  tasks_completed_count: number;
  tasks_in_progress_count: number;
  tasks_pending_count: number;
  blockers: string | null;
  next_day_plan: string | null;
  time_spent_hours: number;
  progress_percent: number;
  created_at: string;
}

export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  phase: "planning" | "milestone" | "delivery" | "meeting";
  due_date: string;
  completed_at: string | null;
  status: "upcoming" | "ongoing" | "completed" | "delayed";
  created_by: string;
  created_at: string;
}

export interface MeetingParticipant {
  id: string;
  meeting_id: string;
  user_id: string;
  rsvp_status: "invited" | "accepted" | "declined" | "busy";
  created_at: string;
}

export type ChatConversationType = "direct" | "group" | "project" | "team";
export type ChatMessageType =
  | "text"
  | "image"
  | "video"
  | "document"
  | "audio"
  | "system"
  | "task_ref"
  | "project_ref"
  | "poll"
  | "announcement";

export type ChatMessageEffect =
  | "celebration"
  | "confetti"
  | "sparkles"
  | "heart_burst"
  | "neon_glow"
  | "bounce"
  | "announcement";

export interface WallpaperConfig {
  id: string;
  category?: string;
  customUrl?: string | null;
  gradientStart?: string;
  gradientEnd?: string;
  pattern?: "none" | "dots" | "grid" | "topo" | "diagonal";
  opacity?: number;
  blur?: number;
  brightness?: number;
  effect?: "none" | "drift" | "orbs" | "starfield" | "shimmer";
}

export interface ChatConversation {
  id: string;
  name: string | null;
  description: string | null;
  type: ChatConversationType;
  avatar_color: string;
  avatar_url?: string | null;
  project_id?: string | null;
  team_id?: string | null;
  only_admins_send?: boolean;
  only_admins_edit?: boolean;
  created_by: string;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMember {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "admin" | "member";
  joined_at: string;
  last_read_at: string;
  last_delivered_at?: string;
  is_pinned?: boolean;
  is_archived?: boolean;
  is_muted?: boolean;
  is_favorite?: boolean;
  is_marked_unread?: boolean;
  custom_nickname?: string | null;
  custom_sound?: string | null;
  wallpaper_override?: WallpaperConfig | null;
  cleared_at?: string | null;
  deleted_at?: string | null;
}

export interface ChatAttachment {
  id: string;
  message_id: string;
  conversation_id: string;
  uploader_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  attachment_kind: "image" | "video" | "document" | "audio";
  duration_seconds?: number | null;
  caption?: string | null;
  created_at: string;
  signed_url?: string | null;
}

export interface ChatMessageReaction {
  id: string;
  message_id: string;
  conversation_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ChatMessageReceipt {
  id: string;
  message_id: string;
  conversation_id: string;
  user_id: string;
  delivered_at: string | null;
  read_at: string | null;
}

export interface ChatPinnedMessage {
  id: string;
  conversation_id: string;
  message_id: string;
  pinned_by: string;
  created_at: string;
}

export interface ChatSavedMessage {
  id: string;
  user_id: string;
  message_id: string;
  conversation_id: string;
  created_at: string;
}

export interface ChatUserSettings {
  user_id: string;
  sound_enabled: boolean;
  desktop_notifications: boolean;
  read_receipts_enabled: boolean;
  show_last_seen: boolean;
  show_online_status: boolean;
  enter_to_send: boolean;
  auto_download_media: boolean;
  wallpaper: string;
  wallpaper_config?: WallpaperConfig | null;
  updated_at: string;
}

export interface ChatPoll {
  id: string;
  conversation_id: string;
  message_id: string;
  creator_id: string;
  question: string;
  options: string[];
  allow_multiple: boolean;
  is_closed: boolean;
  closes_at?: string | null;
  created_at: string;
}

export interface ChatPollVote {
  id: string;
  poll_id: string;
  conversation_id: string;
  user_id: string;
  option_index: number;
  created_at: string;
}

export interface ChatScheduledMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  message_type: string;
  effect?: ChatMessageEffect | null;
  scheduled_for: string;
  status: "pending" | "sent" | "cancelled";
  sent_message_id?: string | null;
  created_at: string;
}

export interface ChatMessageReminder {
  id: string;
  user_id: string;
  conversation_id: string;
  message_id: string;
  remind_at: string;
  note?: string | null;
  is_sent: boolean;
  created_at: string;
}

export interface ChatAdminOverview {
  total_conversations: number;
  direct_count: number;
  group_count: number;
  project_count: number;
  team_count: number;
  active_conversations_24h: number;
  total_messages: number;
  messages_today: number;
  messages_7d: number;
  attachments_count: number;
  storage_bytes: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  message_type?: ChatMessageType;
  effect?: ChatMessageEffect | null;
  reply_to_id?: string | null;
  forwarded_from_id?: string | null;
  forwarded_from_name?: string | null;
  edited_at?: string | null;
  edit_history?: { body: string; edited_at: string }[];
  deleted_for_everyone_at?: string | null;
  deleted_for_user_ids?: string[];
  linked_task_id?: string | null;
  linked_project_id?: string | null;
  mentions?: string[];
  metadata?: Record<string, unknown>;
  created_at: string;
}
