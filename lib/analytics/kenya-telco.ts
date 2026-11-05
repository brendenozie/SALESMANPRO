/**
 * lib/analytics/kenya-telco.ts
 *
 * Lightweight Telco & ISP Resolver for Mobile Video Quality of Experience (QoE) in Kenya.
 * Identifies major mobile network operators (Safaricom, Airtel Kenya, Telkom, Faiba)
 * from client telemetry hints and server IP/ASN headers without external network overhead.
 */

export type KenyaTelcoCarrier =
  | "Safaricom"
  | "Airtel"
  | "Telkom"
  | "Faiba"
  | "WiFi"
  | "Unknown";

export interface NetworkQoEInfo {
  carrier: KenyaTelcoCarrier;
  effectiveType?: string; // "4g" | "3g" | "2g" | "slow-2g"
  downlink?: number; // Estimated Mbps
  rtt?: number; // Round-trip time in ms
  saveData?: boolean;
}

// Well-known IP prefix heuristics for Kenyan mobile operators
const SAFARICOM_PREFIXES = [
  "196.201.", "197.248.", "105.160.", "105.161.", "105.162.", "105.163.",
  "102.68.", "41.90.", "41.139.", "196.207."
];

const AIRTEL_PREFIXES = [
  "197.156.", "102.164.", "102.165.", "41.223.", "41.204."
];

const TELKOM_PREFIXES = [
  "196.200.", "41.206.", "62.24."
];

const FAIBA_PREFIXES = [
  "41.215.", "196.207.128"
];

/**
 * Resolves the mobile network carrier from client hints or incoming request IP headers.
 */
export function resolveKenyaTelco(
  clientHintCarrier?: string,
  ipAddress?: string | null
): KenyaTelcoCarrier {
  // 1. Check explicit client-detected hint
  if (clientHintCarrier && clientHintCarrier !== "Unknown") {
    const norm = clientHintCarrier.toLowerCase();
    if (norm.includes("safaricom")) return "Safaricom";
    if (norm.includes("airtel")) return "Airtel";
    if (norm.includes("telkom") || norm.includes("orange")) return "Telkom";
    if (norm.includes("faiba") || norm.includes("jamii")) return "Faiba";
    if (norm.includes("wifi") || norm.includes("broadband") || norm.includes("ethernet")) return "WiFi";
  }

  // 2. Resolve by IP prefix if available
  if (ipAddress) {
    const cleanIp = ipAddress.split(",")[0].trim();
    if (cleanIp === "127.0.0.1" || cleanIp === "::1" || cleanIp.startsWith("192.168.") || cleanIp.startsWith("10.")) {
      return "WiFi";
    }

    if (SAFARICOM_PREFIXES.some((p) => cleanIp.startsWith(p))) return "Safaricom";
    if (AIRTEL_PREFIXES.some((p) => cleanIp.startsWith(p))) return "Airtel";
    if (TELKOM_PREFIXES.some((p) => cleanIp.startsWith(p))) return "Telkom";
    if (FAIBA_PREFIXES.some((p) => cleanIp.startsWith(p))) return "Faiba";
  }

  return "Unknown";
}

