/**
 * lib/email/domainDnsService.ts
 *
 * Conflict-Safe Custom Domain DNS Provisioning & Live Verification Engine.
 * - Generates domain ownership verification TXT token + 2048-bit RSA DKIM keypair
 * - Inspects live DNS (TXT, MX, DMARC) before issuing instructions
 * - NEVER instructs tenants to create duplicate SPF records (RFC 7208) or overwrite existing MX records
 * - Produces merged SPF records, lookup-count warnings, and plain-English guided DNS steps
 */

import crypto from "crypto";
import dns from "dns";
import prisma from "@/server/db/prismadb";
import { encryptEmailSecret } from "./security";

export interface DnsRecordGuidance {
  purpose: "OWNERSHIP" | "SPF" | "DKIM" | "DMARC" | "MX_INBOUND";
  recordType: "TXT" | "CNAME" | "MX";
  host: string;
  recommendedValue: string;
  status: "VERIFIED" | "PENDING" | "CONFLICT" | "OPTIONAL" | "EXISTING_EXTERNAL";
  existingValue?: string | null;
  actionRequired: "ADD" | "MODIFY_EXISTING" | "NONE" | "OPTIONAL";
  explanation: string;
  warning?: string;
}

export interface DomainDnsReport {
  domain: string;
  checkedAt: string;
  overallStatus: "VERIFIED" | "PARTIAL" | "PENDING";
  ownershipVerified: boolean;
  spfStatus: "VERIFIED" | "CONFLICT" | "MISSING";
  dkimStatus: "VERIFIED" | "MISSING";
  dmarcStatus: "VERIFIED" | "MISSING";
  mxStatus: "VERIFIED" | "EXISTING_EXTERNAL" | "OPTIONAL";
  records: DnsRecordGuidance[];
}

const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
}

export function isValidDomainName(domain: string): boolean {
  return DOMAIN_REGEX.test(domain) && domain.length <= 253;
}

/**
 * Conflict-safe SPF record merger (RFC 7208 compliant).
 * Counts DNS lookup mechanisms to warn if approaching the 10-lookup hard limit.
 */
export function buildConflictSafeSpf(
  existingSpfRecords: string[],
  requiredInclude: string
): {
  status: "VERIFIED" | "CONFLICT" | "MISSING";
  actionRequired: "ADD" | "MODIFY_EXISTING" | "NONE";
  recommendedValue: string;
  existingValue: string | null;
  warning?: string;
} {
  if (existingSpfRecords.length > 1) {
    return {
      status: "CONFLICT",
      actionRequired: "MODIFY_EXISTING",
      recommendedValue: `v=spf1 include:${requiredInclude} ~all`,
      existingValue: existingSpfRecords.join(" | "),
      warning:
        "CRITICAL DNS CONFLICT: Multiple v=spf1 TXT records detected. RFC 7208 invalidates SPF when more than one v=spf1 record exists. Merge them into a single TXT record.",
    };
  }

  if (existingSpfRecords.length === 0) {
    return {
      status: "MISSING",
      actionRequired: "ADD",
      recommendedValue: `v=spf1 include:${requiredInclude} ~all`,
      existingValue: null,
    };
  }

  const existing = existingSpfRecords[0].trim();
  const hasInclude = existing.toLowerCase().includes(`include:${requiredInclude.toLowerCase()}`);

  if (hasInclude) {
    return {
      status: "VERIFIED",
      actionRequired: "NONE",
      recommendedValue: existing,
      existingValue: existing,
    };
  }

  // Safely splice include before the trailing all mechanism (~all, -all, ?all, +all)
  const allMatch = existing.match(/([~?+-]all)\s*$/i);
  const merged = allMatch
    ? `${existing.slice(0, allMatch.index).trim()} include:${requiredInclude} ${allMatch[1]}`
    : `${existing} include:${requiredInclude} ~all`;

  // Estimate DNS lookups (include:, a, mx, ptr, exists:, redirect=)
  const lookupMechanisms = merged.match(/\b(include:|a\b|mx\b|ptr\b|exists:|redirect=)/gi) || [];
  const warning =
    lookupMechanisms.length > 8
      ? `Your merged SPF record uses ~${lookupMechanisms.length} DNS lookups (RFC 7208 limit is 10). Consider flattening unused includes.`
      : "Do NOT create a second SPF TXT record. Edit your existing v=spf1 TXT record and replace it with the merged value shown.";

  return {
    status: "CONFLICT",
    actionRequired: "MODIFY_EXISTING",
    recommendedValue: merged,
    existingValue: existing,
    warning,
  };
}

/**
 * Generates a 2048-bit RSA DKIM keypair and encrypts the private key at rest.
 */
export function generateDkimKeypair(): {
  publicKeyDnsValue: string;
  privateKeyEncrypted: { value: string; iv: string; tag: string };
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const base64Pub = publicKey
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");

  return {
    publicKeyDnsValue: `v=DKIM1; k=rsa; p=${base64Pub}`,
    privateKeyEncrypted: encryptEmailSecret(privateKey),
  };
}

async function safeResolveTxt(host: string): Promise<string[]> {
  try {
    const chunks = await dns.promises.resolveTxt(host);
    return chunks.map((parts) => parts.join(""));
  } catch {
    return [];
  }
}

async function safeResolveMx(host: string): Promise<Array<{ exchange: string; priority: number }>> {
  try {
    return await dns.promises.resolveMx(host);
  } catch {
    return [];
  }
}

/**
 * Runs a live, conflict-safe DNS inspection for a tenant's EmailDomain.
 */
export async function inspectDomainDns(params: {
  domain: string;
  verificationToken: string;
  dkimSelector: string;
  dkimPublicKey?: string | null;
  requiredSpfInclude?: string;
}): Promise<DomainDnsReport> {
  const {
    domain,
    verificationToken,
    dkimSelector,
    dkimPublicKey,
    requiredSpfInclude = process.env.PLATFORM_SPF_INCLUDE || "amazonses.com",
  } = params;

  const verifyHost = `_salesmanpro-verify.${domain}`;
  const dkimHost = `${dkimSelector}._domainkey.${domain}`;
  const dmarcHost = `_dmarc.${domain}`;
  const inboundSubdomain = `reply.${domain}`;

  const [verifyTxt, rootTxt, dkimTxt, dmarcTxt, rootMx, subMx] = await Promise.all([
    safeResolveTxt(verifyHost),
    safeResolveTxt(domain),
    safeResolveTxt(dkimHost),
    safeResolveTxt(dmarcHost),
    safeResolveMx(domain),
    safeResolveMx(inboundSubdomain),
  ]);

  // 1. Ownership Verification
  const expectedVerifyValue = `sp-verify=${verificationToken}`;
  const ownershipVerified = verifyTxt.some(
    (txt) => txt.trim() === expectedVerifyValue || txt.includes(verificationToken)
  );

  // 2. Conflict-Safe SPF Check
  const existingSpf = rootTxt.filter((r) => r.trim().toLowerCase().startsWith("v=spf1"));
  const spfCheck = buildConflictSafeSpf(existingSpf, requiredSpfInclude);

  // 3. DKIM Check
  const expectedDkim = dkimPublicKey || "v=DKIM1; k=rsa; p=...";
  const dkimVerified = dkimTxt.some((r) => r.includes("v=DKIM1") && r.includes("p="));

  // 4. DMARC Check
  const existingDmarc = dmarcTxt.find((r) => r.trim().toLowerCase().startsWith("v=dmarc1")) || null;
  const dmarcVerified = Boolean(existingDmarc);

  // 5. Conflict-Safe MX Check (never overwrite existing corporate MX!)
  const hasRootMx = rootMx.length > 0;
  const hasInboundSubMx = subMx.length > 0;
  const mxStatus: "VERIFIED" | "EXISTING_EXTERNAL" | "OPTIONAL" = hasInboundSubMx
    ? "VERIFIED"
    : hasRootMx
    ? "EXISTING_EXTERNAL"
    : "OPTIONAL";

  const records: DnsRecordGuidance[] = [
    {
      purpose: "OWNERSHIP",
      recordType: "TXT",
      host: verifyHost,
      recommendedValue: expectedVerifyValue,
      status: ownershipVerified ? "VERIFIED" : "PENDING",
      existingValue: verifyTxt[0] || null,
      actionRequired: ownershipVerified ? "NONE" : "ADD",
      explanation: "Proves your business owns this domain before SalesmanPro authorizes sending.",
    },
    {
      purpose: "SPF",
      recordType: "TXT",
      host: domain,
      recommendedValue: spfCheck.recommendedValue,
      status: spfCheck.status === "MISSING" ? "PENDING" : spfCheck.status,
      existingValue: spfCheck.existingValue,
      actionRequired: spfCheck.actionRequired,
      explanation:
        "Authorizes SalesmanPro's managed mail infrastructure to send emails on behalf of your domain.",
      warning: spfCheck.warning,
    },
    {
      purpose: "DKIM",
      recordType: "TXT",
      host: dkimHost,
      recommendedValue: expectedDkim,
      status: dkimVerified ? "VERIFIED" : "PENDING",
      existingValue: dkimTxt[0] || null,
      actionRequired: dkimVerified ? "NONE" : "ADD",
      explanation:
        "Cryptographically signs every outgoing email so Gmail, Outlook, and Yahoo verify authenticity.",
    },
    {
      purpose: "DMARC",
      recordType: "TXT",
      host: dmarcHost,
      recommendedValue: existingDmarc || `v=DMARC1; p=none; rua=mailto:dmarc@${domain}`,
      status: dmarcVerified ? "VERIFIED" : "PENDING",
      existingValue: existingDmarc,
      actionRequired: dmarcVerified ? "NONE" : "ADD",
      explanation:
        "Protects your brand from spoofing and phishing. Start with p=none for safe monitoring.",
    },
    {
      purpose: "MX_INBOUND",
      recordType: "MX",
      host: inboundSubdomain,
      recommendedValue: `10 ${process.env.PLATFORM_INBOUND_MX_HOST || "inbound-smtp.us-east-1.amazonaws.com"}`,
      status: mxStatus,
      existingValue: hasRootMx
        ? `Root MX active: ${rootMx.map((m) => m.exchange).join(", ")}`
        : null,
      actionRequired: "OPTIONAL",
      explanation:
        "Optional: Add this MX record ONLY on the reply subdomain to receive inbound replies directly in SalesmanPro without touching your existing corporate mailbox.",
      warning: hasRootMx
        ? "Existing corporate MX records detected on your root domain. Do NOT delete or overwrite your root MX records."
        : undefined,
    },
  ];

  const coreVerified = ownershipVerified && spfCheck.status === "VERIFIED" && dkimVerified;
  const anyVerified = ownershipVerified || spfCheck.status === "VERIFIED" || dkimVerified || dmarcVerified;

  return {
    domain,
    checkedAt: new Date().toISOString(),
    overallStatus: coreVerified ? "VERIFIED" : anyVerified ? "PARTIAL" : "PENDING",
    ownershipVerified,
    spfStatus: spfCheck.status,
    dkimStatus: dkimVerified ? "VERIFIED" : "MISSING",
    dmarcStatus: dmarcVerified ? "VERIFIED" : "MISSING",
    mxStatus,
    records,
  };
}

export async function createTenantEmailDomain(companyId: string, rawDomain: string) {
  const domain = normalizeDomain(rawDomain);
  if (!isValidDomainName(domain)) {
    throw new Error("Please enter a valid domain name (e.g. company.co.ke)");
  }

  // Enforce tenant domain quota
  const [existingCount, quota] = await Promise.all([
    prisma.emailDomain.count({ where: { companyId } }),
    prisma.emailTenantQuota.findUnique({ where: { companyId } }),
  ]);
  const maxDomains = quota?.maxDomains ?? 3;
  if (existingCount >= maxDomains) {
    throw new Error(`Domain limit reached (${maxDomains}). Contact support to increase your quota.`);
  }

  const verificationToken = crypto.randomBytes(16).toString("hex");
  const dkim = generateDkimKeypair();
  const dkimSelector = "sp1";

  const initialReport = await inspectDomainDns({
    domain,
    verificationToken,
    dkimSelector,
    dkimPublicKey: dkim.publicKeyDnsValue,
  });

  return prisma.emailDomain.create({
    data: {
      companyId,
      domain,
      verificationToken,
      status: initialReport.overallStatus,
      ownershipVerified: initialReport.ownershipVerified,
      spfStatus: initialReport.spfStatus,
      dkimStatus: initialReport.dkimStatus,
      dmarcStatus: initialReport.dmarcStatus,
      mxStatus: initialReport.mxStatus,
      dkimSelector,
      dkimPublicKey: dkim.publicKeyDnsValue,
      dkimPrivateKeyEncrypted: dkim.privateKeyEncrypted.value,
      dkimPrivateKeyIv: dkim.privateKeyEncrypted.iv,
      dkimPrivateKeyTag: dkim.privateKeyEncrypted.tag,
      sendingEnabled: initialReport.overallStatus === "VERIFIED",
      dnsReport: initialReport as any,
      lastCheckedAt: new Date(),
      verifiedAt: initialReport.overallStatus === "VERIFIED" ? new Date() : null,
    },
  });
}

export async function verifyTenantEmailDomain(domainId: string, companyId: string) {
  const record = await prisma.emailDomain.findFirst({
    where: { id: domainId, companyId },
  });
  if (!record) {
    throw new Error("Email domain not found for this workspace");
  }

  const report = await inspectDomainDns({
    domain: record.domain,
    verificationToken: record.verificationToken,
    dkimSelector: record.dkimSelector,
    dkimPublicKey: record.dkimPublicKey,
  });

  const updated = await prisma.emailDomain.update({
    where: { id: record.id },
    data: {
      status: report.overallStatus,
      ownershipVerified: report.ownershipVerified,
      spfStatus: report.spfStatus,
      dkimStatus: report.dkimStatus,
      dmarcStatus: report.dmarcStatus,
      mxStatus: report.mxStatus,
      sendingEnabled: report.overallStatus === "VERIFIED",
      dnsReport: report as any,
      lastCheckedAt: new Date(),
      verifiedAt: report.overallStatus === "VERIFIED" ? new Date() : record.verifiedAt,
    },
  });

  return { domain: updated, report };
}
