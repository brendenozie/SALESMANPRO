/**
 * Unified Access Control & Identity Management Types
 * SalesmanPro Shared Platform Core
 */

export type SubjectType =
  | "EMPLOYEE"
  | "STUDENT"
  | "GUARDIAN"
  | "RESIDENT"
  | "TENANT"
  | "VISITOR"
  | "CONTRACTOR"
  | "GUARD";

export type CredentialType =
  | "FINGERPRINT_TEMPLATE_REF"
  | "FACE_TEMPLATE_REF"
  | "RFID_MIFARE_UID"
  | "NFC_CARD"
  | "DYNAMIC_QR_TOTP"
  | "STATIC_QR_TOKEN"
  | "PIN_CODE"
  | "BLE_BEACON_ID";

export type DeviceProtocol =
  | "ZKTECO_ADMS_HTTP"
  | "ZKTECO_STANDALONE_TCP"
  | "HIKVISION_ISAPI"
  | "HIKVISION_ISUP"
  | "DAHUA_CGI"
  | "ANDROID_NATIVE_BRIDGE"
  | "WIEGAND_GATEWAY"
  | "GENERIC_WEBHOOK";

export type AccessPointType =
  | "DOOR_OFFICE"
  | "DOOR_WAREHOUSE"
  | "GATE_PEDESTRIAN"
  | "GATE_VEHICLE_BARRIER"
  | "TURNSTILE"
  | "CLASSROOM_DOOR"
  | "HOSTEL_PORTAL"
  | "RESTRICTED_SAFE";

export type AccessDecision =
  | "GRANTED"
  | "DENIED_UNREGISTERED"
  | "DENIED_OUTSIDE_SCHEDULE"
  | "DENIED_POINT_UNAUTHORIZED"
  | "DENIED_EXPIRED"
  | "DENIED_SUSPENDED"
  | "DENIED_DUPLICATE_ANTI_PASSBACK"
  | "DENIED_EMERGENCY_LOCKDOWN";

export type DirectionType = "ENTRY" | "EXIT" | "BIDIRECTIONAL" | "UNKNOWN";

export interface ScheduleInterval {
  start: string; // "HH:MM" 24hr format
  end: string;   // "HH:MM" 24hr format
}

export interface WeeklyScheduleMask {
  mon?: ScheduleInterval[];
  tue?: ScheduleInterval[];
  wed?: ScheduleInterval[];
  thu?: ScheduleInterval[];
  fri?: ScheduleInterval[];
  sat?: ScheduleInterval[];
  sun?: ScheduleInterval[];
}

export interface NormalizedAccessEvent {
  companyId: string;
  serialNumber: string;
  hardwareTokenId?: string;
  cardUid?: string;
  timestamp: Date;
  direction: DirectionType;
  authMethod: CredentialType;
  rawIdentifier?: string;
  decision?: AccessDecision;
  rejectionReason?: string;
  isOfflineEvent?: boolean;
  localSequence?: number;
  relayTriggered?: boolean;
}

export interface DeviceStatusReport {
  isOnline: boolean;
  lastHeartbeat: Date;
  enrolledUsersCount?: number;
  fingerprintsCount?: number;
  facesCount?: number;
  cardsCount?: number;
  unpushedLogsCount?: number;
  firmwareVersion?: string;
  ipAddress?: string;
}

export interface DynamicQrPassPayload {
  passId: string;
  companyId: string;
  hostSubjectId: string;
  visitorName: string;
  validFrom: number; // Unix timestamp ms
  validTo: number;   // Unix timestamp ms
  salt: string;
}

