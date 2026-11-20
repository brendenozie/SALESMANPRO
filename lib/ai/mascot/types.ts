/**
 * lib/ai/mascot/types.ts
 *
 * Core TypeScript contracts and schemas for the SalesmanPro AI Mascot.
 * Role-aware, category-aware, store-isolated operational AI assistant.
 */

export type MascotState =
  | "idle"
  | "greeting"
  | "listening"
  | "listening_wake_word"
  | "wake_word_detected"
  | "capturing_speech"
  | "transcribing"
  | "understanding"
  | "thinking"
  | "planning"
  | "working"
  | "delegating"
  | "processing"
  | "executing"
  | "success"
  | "needs_approval"
  | "waiting_approval"
  | "warning"
  | "error"
  | "escalation"
  | "speaking"
  | "paused"
  | "minimized"
  | "expanded"
  | "unavailable";

export type MascotActionRiskLevel =
  | "SAFE_READ"
  | "SAFE_WRITE"
  | "SENSITIVE_WRITE"
  | "FINANCIAL"
  | "EXTERNAL_COMMUNICATION"
  | "MARKETING"
  | "DESTRUCTIVE";

/**
 * 7-Level Risk Tier as mandated by the Universal AI Mascot Directive
 */
export type MascotRiskTier =
  | "LEVEL_1_INFO"
  | "LEVEL_2_READ"
  | "LEVEL_3_GENERATION"
  | "LEVEL_4_PREPARATION"
  | "LEVEL_5_EXECUTION"
  | "LEVEL_6_EXTERNAL_ACTION"
  | "LEVEL_7_SENSITIVE_ACTION";

export type MascotActionType = "READ" | "PREPARE" | "EXECUTE";

export type MascotModule =
  | "products"
  | "inventory"
  | "orders"
  | "pricing"
  | "finance"
  | "marketing"
  | "messaging"
  | "marketplace"
  | "staff"
  | "education"
  | "lms"
  | "property"
  | "restaurant"
  | "service"
  | "website"
  | "integrations"
  | "creative"
  | "commerce"
  | "customers"
  | "bookings"
  | "workforce"
  | "reporting"
  | "logistics"
  | "events"
  | "nonprofit"
  | "onboarding"
  | "navigation"
  | "system";

export interface MascotCapability {
  id: string;
  module: MascotModule;
  capability: string;
  name: string;
  description: string;
  actionType: MascotActionType;
  riskLevel: MascotActionRiskLevel;
  riskTier?: MascotRiskTier;
  roles: string[]; // Allowed user roles (e.g. "ADMIN", "MANAGER", "AGENT", "STAFF", "TEACHER", "SUPER_ADMIN")
  storeCategories: string[]; // Supported store categories, ["*"] for all
  requiredPermissions: string[];
  requiresApproval: boolean;
  requiresConfirmation?: boolean;
  creditCost: number;
  sensitive: boolean;
  suggestedPrompts: string[];
  canonicalEndpoint?: string;
  navigationRoute?: string;
  implementationStatus?: "VERIFIED" | "IMPLEMENTED" | "PARTIAL" | "PREVIEW_ONLY";
  verified?: boolean;
  requiredSubscriptionTier?: string;
  knownLimitations?: string;
  delegatedAgentKey?: string; // Binds capability to specialized workforce agent
  executionHandler?: "CANONICAL_ACTION" | "WORKFORCE_TOOL" | "WORKFORCE_AGENT";
}

export interface MascotContext {
  userId: string;
  userEmail: string;
  userName: string;
  userRole: string;
  companyId: string;
  companyName: string;
  storeSlug: string;
  storeCategory: string;
  storeVariant?: string;
  currentPath: string;
  enabledModules: string[];
  aiCreditBalance: number;
  mascotEnabled: boolean;
  isSuperAdmin: boolean;
  isPlatformScope: boolean;
  isOnboardingScope?: boolean;
  subscriptionTier?: string;
}

export type MascotVoiceMode = "NORMAL" | "HEY_SELLY" | "CONTINUOUS";

export interface MascotSettings {
  enabled: boolean;
  name: string; // e.g. "Selly" or custom store mascot name
  character: "alex" | "byte" | "nova";
  size: "compact" | "normal" | "large";
  defaultPosition: "bottom-right" | "bottom-left" | "top-right";
  animationLevel: "subtle" | "dynamic" | "disabled";
  voiceEnabled: boolean;
  voiceMode?: MascotVoiceMode; // Phase 14: NORMAL (Push-to-Talk), HEY_SELLY (Local Wake-Word Standby), CONTINUOUS
  wakeWordEnabled: boolean;
  wakeWordSensitivity?: number; // 0.1 (strict) to 1.0 (sensitive), default 0.6
  wakePhrases: string[]; // e.g. ["hey selly", "hi selly", "okay selly", "hey mascot", "selly"]
  language: "en-US" | "en-KE" | "sw-KE" | string;
  continuousListening: boolean;
  backgroundListeningEnabled?: boolean; // Only active where OS/platform permits
  autoListenFollowUp: boolean;
  followUpTimeoutSec: number;
  activeInactivityTimeoutSec?: number; // 30, 45 (default), 60, 120
  autoSleepSec?: number;
  maxVoiceSessionSec?: number;
  wakeWordForegroundOnly?: boolean;
  interruptionEnabled: boolean;
  voiceType: "professional" | "friendly" | "executive";
  voiceSpeed: number;
  autoSpeak: boolean;
  moduleToggles: Record<MascotModule, boolean>;
  roleRestrictions: Record<string, string[]>; // role -> restricted capability IDs
  approvalOverrides: Record<string, boolean>; // capabilityId -> requiresApproval override
}

export interface MascotReferencedEntity {
  type: "orders" | "products" | "customers" | "tasks" | "campaign" | "financial_report" | string;
  ids: string[];
  count?: number;
  label?: string;
  module?: string;
  details?: any;
  timestamp: number;
}

export interface MascotMessage {
  id: string;
  conversationId?: string;
  sender: "user" | "mascot" | "system";
  role?: "user" | "mascot" | "system";
  text: string;
  timestamp: string;
  createdAt?: string;
  intent?: string;
  entities?: Record<string, any>;
  state?: MascotState;
  suggestedActions?: string[];
  deepLinks?: Array<{ label: string; href: string; icon?: string }>;
  actionCard?: MascotActionCard;
  data?: Record<string, any>;
  taskId?: string;
  creditCost?: number;
  creditsConsumed?: number;
  creditTransactionId?: string;
}

export interface MascotConversation {
  conversationId: string;
  userId: string;
  companyId: string | null;
  storeSlug: string | null;
  agentKey: string;
  title: string;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  referencedEntity?: MascotReferencedEntity;
  activeTaskIds: string[];
  messages: MascotMessage[];
}

export interface MascotActionCard {
  id: string;
  capabilityId?: string;
  title: string;
  description?: string;
  riskLevel: MascotActionRiskLevel;
  requiresApproval?: boolean;
  status?: "draft" | "pending_approval" | "approved" | "rejected" | "executed" | "failed" | "missing_dependency";
  payload?: Record<string, any>;
  previewData?: Record<string, any>;
  beforeState?: any;
  afterState?: any;
  affectedCount?: number;
  approvalId?: string;
  errorMessage?: string;
  type?: string;
  summary?: string;
  affectedRecordsCount?: number;
  changesPreview?: Array<{ field: string; oldValue?: any; newValue?: any }>;
  primaryActionLabel?: string;
  primaryActionPayload?: any;
  cancelActionLabel?: string;
  actionUrl?: string;
  actionUrlLabel?: string;
  missingDependencyName?: string;
}

export interface MascotExecutionResult {
  success: boolean;
  summary: string;
  data?: any;
  deepLinks?: Array<{ label: string; href: string; icon?: string }>;
  actionCard?: MascotActionCard;
  requiresApproval?: boolean;
  creditsConsumed?: number;
  error?: string;
  delegatedAgent?: string;
}

export interface ProactiveAlert {
  id: string;
  category: "INVENTORY" | "ORDERS" | "GRIEVANCE" | "APPROVALS" | "PERFORMANCE" | "SYSTEM" | "MARKETING" | "BOOKINGS";
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "INFO";
  title: string;
  message: string;
  observation: string;
  recommendation: string;
  expectedBenefit?: string;
  potentialRisk?: string;
  lifecycleState?: "OBSERVED" | "ANALYZED" | "RECOMMENDED" | "AWAITING_APPROVAL" | "APPROVED" | "EXECUTING" | "VERIFIED" | "COMPLETED" | "REJECTED" | "FAILED" | "CANCELLED" | "EXPIRED";
  actionableCapabilityId?: string;
  actionPayload?: Record<string, any>;
  deepLink?: { label: string; href: string };
  createdAt: string;
}
