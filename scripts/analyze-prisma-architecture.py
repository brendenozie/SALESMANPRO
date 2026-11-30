#!/usr/bin/env python3
"""
SalesmanPro Prisma-to-Offline Architecture Analyzer.
Refines classifications (0 unclassified), resolves indirect tenant ownership,
cross-references verticalSnapshotService.ts & LocalDatabaseSchema.cs,
and generates all architecture deliverables + per-vertical coverage scores.
"""

import json
import os
import re
from collections import defaultdict, deque

BASE_DIR = r"c:\Users\Brenden\Desktop\SalesForce\SalesMan"
PRISMA_OUT = os.path.join(BASE_DIR, "docs", "offline-architecture", "prisma")
ARCH_OUT = os.path.join(BASE_DIR, "docs", "offline-architecture")
SNAPSHOT_SVC_PATH = os.path.join(BASE_DIR, "lib", "sync", "verticalSnapshotService.ts")
LOCAL_SCHEMA_PATH = r"C:\Users\Brenden\source\repos\SalesmanProDesktop\Data\LocalDatabaseSchema.cs"


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def extract_snapshot_delegates():
    """Extract all Prisma model names currently covered by verticalSnapshotService.ts."""
    with open(SNAPSHOT_SVC_PATH, "r", encoding="utf-8") as f:
        text = f.read()

    specs = {}
    current_group = "UNKNOWN"
    for line in text.splitlines():
        gm = re.match(r"const\s+(\w+_SPECS)\s*:", line.strip())
        if gm:
            current_group = gm.group(1)
        sm = re.search(r'\{\s*key:\s*"([^"]+)",\s*delegates:\s*\[([^\]]+)\]', line)
        if sm:
            key = sm.group(1)
            delegates = [d.strip().strip('"').strip("'") for d in sm.group(2).split(",")]
            specs[key] = {
                "key": key,
                "group": current_group,
                "delegates": delegates,
            }
    return specs


def extract_local_tables():
    """Extract dedicated SQLite tables from LocalDatabaseSchema.cs."""
    with open(LOCAL_SCHEMA_PATH, "r", encoding="utf-8") as f:
        text = f.read()
    tables = re.findall(r"CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(", text)
    return sorted(set(tables))


def classify_domain(model_name):
    """Comprehensive, deterministic domain classifier with zero unclassified models."""
    n = model_name.lower()

    rules = [
        ("education", [
            "student", "educator", "teacher", "classroom", "course", "academic",
            "term", "exam", "grade", "feeitem", "feestructure", "studentfee",
            "schoolfee", "library", "hostel", "lesson", "curriculum", "timetable",
            "classschedule", "attendanceRecord", "parent", "scholar", "campus"
        ]),
        ("healthcare", [
            "patient", "doctor", "clinic", "clinical", "prescription", "diagnosis",
            "laborder", "medical", "health", "nurse", "ward", "pharmacy", "referral"
        ]),
        ("hospitality", [
            "restaurant", "table", "recipe", "ingredient", "kitchen", "dish",
            "dining", "hotel", "housekeeping", "guest", "menu"
        ]),
        ("property", [
            "property", "lease", "rent", "landlord", "showing", "inquiry",
            "tenantaccess", "maintenance"
        ]),
        ("fitness", [
            "fitness", "gym", "workout", "trainer", "membershipplan"
        ]),
        ("travel_transport", [
            "tour", "destination", "transport", "vehicle", "driver", "safari",
            "departure", "route", "shift"
        ]),
        ("nonprofit_community", [
            "nonprofit", "donor", "donation", "beneficiary", "volunteer",
            "grant", "impactindicator", "community", "governancemeeting",
            "assistance", "benefit"
        ]),
        ("logistics_delivery", [
            "delivery", "rider", "shipping", "dispatch", "tracking", "hub"
        ]),
        ("retail_pos", [
            "product", "variant", "inventory", "stock", "warehouse", "supplier",
            "purchaseorder", "order", "cart", "checkout", "pos", "receipt",
            "return", "promotion", "coupon", "discount", "quotation",
            "marketplacelisting", "wishlist", "recentlyviewed", "collection"
        ]),
        ("services_bookings", [
            "service", "booking", "appointment", "jobcard", "event", "ticket",
            "visitorpass", "equipment", "asset", "project", "case"
        ]),
        ("finance_accounting", [
            "payment", "invoice", "etims", "kra", "tax", "expense", "budget",
            "chartofaccount", "journal", "ledger", "transaction", "credit",
            "commission", "withdrawal", "payout", "settlement", "directpay",
            "bill", "subscription", "billing", "plan", "wallet", "mpesa",
            "currency", "idempotency"
        ]),
        ("hr_staff", [
            "staff", "employee", "leave", "payroll", "department", "role",
            "userrole", "salesagent", "candidate", "accesssubject", "expert"
        ]),
        ("crm_comms", [
            "customer", "client", "consumer", "lead", "deal", "loyalty",
            "campaign", "newsletter", "email", "sms", "whatsapp", "conversation",
            "message", "discussion", "comment", "review", "testimonial",
            "feedback", "support", "notification", "announcement", "growthprospect"
        ]),
        ("cms_marketing", [
            "website", "blog", "seoblog", "seo", "writer", "podcast", "faq",
            "gallery", "banner", "photo", "video", "media", "content",
            "pagesection", "social", "ad", "marketing", "apppromo", "corevalues",
            "policy", "document", "tag", "target"
        ]),
        ("ai_automation", [
            "ai", "agent", "knowledgebase", "knowledgedocument"
        ]),
        ("platform_sync", [
            "company", "store", "location", "address", "user", "session",
            "device", "sync", "access", "route", "featureflag", "setting",
            "config", "cloudasset", "cloudstorage", "downloadentitlement",
            "verificationtoken", "activity", "module", "package", "compliance"
        ]),
        ("monitoring_infra", [
            "monitoring", "backup", "database", "audit", "log", "metric", "alert",
            "incident", "error", "analytics"
        ]),
    ]

    for domain, keywords in rules:
        for kw in keywords:
            if kw.lower() in n:
                return domain

    # Fallback based on exact remaining model names
    fallback = {
        "Address": "platform_sync",
        "Client": "crm_comms",
        "Consumer": "crm_comms",
        "Request": "services_bookings",
        "Question": "cms_marketing",
        "Sponsor": "nonprofit_community",
        "OfferContract": "hr_staff",
        "LegalContract": "finance_accounting",
        "ListingCapacityPackage": "platform_sync",
        "ListingDailyMetric": "monitoring_infra",
        "ListingEntitlementAudit": "platform_sync",
        "GhubaDailyMetric": "monitoring_infra",
        "GhubaOrderMessage": "retail_pos",
        "StoreDailyMetric": "monitoring_infra",
        "StorePrinter": "retail_pos",
        "StorePrinterAssignment": "retail_pos",
        "StoreQualityAudit": "monitoring_infra",
        "StoreQualityIssue": "monitoring_infra",
        "StoreQualityTestRun": "monitoring_infra",
    }
    return fallback.get(model_name, "platform_sync")


def refine_offline_tier(model_name, domain, fields):
    """Classify into Tiers A, B, C, D, E with clear operational reasoning."""
    n = model_name.lower()

    # Tier E: Cloud-Only (Infra, Monitoring, AI execution, Webhooks, Backups, Platform Admin, OAuth)
    tier_e_exact = {
        "VerificationToken", "Plan", "PlatformAIModel", "PlatformAIProvider",
        "PlatformAIServiceConfig", "PlatformDeliveryConfig", "PlatformSocialAppConfig",
        "DatabaseBackup", "DatabaseRestoreJob", "BackupSystemConfig",
        "SocialIntegration", "EmailWebhookEvent", "WhatsAppWebhookEvent",
        "MediaJob", "AIGenerationJob", "DeviceSyncJob", "SyncSequenceCounter",
        "SyncChangeLog", "SyncConflictRecord", "SyncOperationReceipt",
        "MonitoringAlert", "MonitoringError", "MonitoringExternalServiceCheck",
        "MonitoringIncident", "MonitoringMetric", "MonitoringMetricAggregate",
        "MonitoringRequest", "MonitoringServer", "RouteRegistryEntry", "RoutePolicySnapshot",
        "FeatureFlagEntry", "CloudStoragePolicy", "CloudAssetReference",
        "EmailDomain", "EmailSuppression", "MarketplaceSupplyGap",
    }
    if model_name in tier_e_exact or n.startswith("monitoring") or n.startswith("aiagent") or "webhook" in n:
        return "E", "Cloud-only platform, monitoring, AI orchestration, or sync infrastructure model"

    # Tier C: Historical / Audit / Metrics / Logs
    if any(k in n for k in ["dailymetric", "metrics", "audit", "log", "analytics", "interactionevent", "usage", "history", "attempt"]):
        return "C", "Historical metric, audit trail, or event log (append/archive)"

    # Tier A: Essential Operational (core daily transactions & master operational records)
    tier_a_domains = {"retail_pos", "education", "healthcare", "hospitality", "property", "fitness", "travel_transport", "services_bookings"}
    if domain in tier_a_domains:
        # Config/template/category models within operational domains go to Tier B
        if any(k in n for k in ["category", "template", "setting", "config", "rule", "structure", "plan", "year", "term", "level", "department", "area", "block", "route", "policy"]):
            return "B", f"Supporting configuration/taxonomy for {domain}"
        return "A", f"Essential operational model for {domain}"

    if domain == "finance_accounting":
        if any(k in n for k in ["payment", "invoice", "expense", "etims", "transaction", "ledger", "credit", "bill", "receipt", "quotation", "journal"]):
            return "A", "Essential financial/transactional record for offline business operations"
        return "B", "Supporting financial configuration or subscription metadata"

    if domain == "hr_staff":
        if any(k in n for k in ["staffprofile", "staffattendance", "staffschedule", "staffleave", "staffpayroll", "salesagent"]):
            return "A", "Essential staff identity, attendance, and operations"
        return "B", "Supporting HR role/department/permission definition"

    if domain == "crm_comms":
        if model_name in {"Customer", "Client", "Lead", "SupportTicket", "TicketMessage", "Conversation", "Message"}:
            return "A", "Essential customer/CRM record for daily operations"
        if any(k in n for k in ["template", "configuration", "preference", "category"]):
            return "B", "Supporting communications configuration"
        return "D", "Deferred CRM/marketing/outbound communications"

    if domain == "nonprofit_community":
        if model_name in {"Donor", "Donation", "Beneficiary", "NonprofitMember", "VolunteerProfile", "Grant"}:
            return "A", "Essential nonprofit operational record"
        return "B", "Supporting nonprofit program/community metadata"

    if domain == "logistics_delivery":
        if model_name in {"Delivery", "DeliveryRequest", "DeliveryStop", "DeliveryProof", "RiderProfile"}:
            return "A", "Essential delivery/fulfillment operational record"
        return "D", "Deferred logistics/bidding/dispute record"

    if domain == "platform_sync":
        if model_name in {"Company", "CompanyLocation", "CompanySettings", "Locations", "Location", "User", "RegisteredDevice", "Settings"}:
            return "B", "Essential tenant/store/user/device configuration required for bootstrap"
        if model_name == "Session":
            return "A", "Active operator session state"
        return "B" if any(k in n for k in ["setting", "config", "access", "address", "printer"]) else "D", "Platform/tenant supporting model"

    if domain == "cms_marketing":
        if any(k in n for k in ["website", "blog", "seo", "podcast", "gallery", "banner", "photo", "video", "faq", "testimonial", "media"]):
            return "D", "Deferred CMS/marketing/media asset"
        return "B", "Supporting document/policy/content configuration"

    return "D", "Deferred secondary operational model"


def resolve_indirect_tenant(tenant_map, dep_graph):
    """Resolve global_or_indirect models by walking parent relations in dependency graph."""
    resolved = {}
    for model, info in tenant_map.items():
        if info["isolationLevel"] != "global_or_indirect":
            resolved[model] = info
            continue

        parents = dep_graph.get(model, {}).get("requiredParents", []) + dep_graph.get(model, {}).get("optionalParents", [])
        inferred = None
        for p in parents:
            p_info = tenant_map.get(p)
            if p_info and p_info["isolationLevel"] not in ("global_or_indirect", "unknown"):
                inferred = f"indirect_via:{p}({p_info['isolationLevel']})"
                break

        new_info = dict(info)
        new_info["isolationLevel"] = inferred if inferred else "global_shared"
        new_info["inferredFromParents"] = parents[:5]
        resolved[model] = new_info
    return resolved


def main():
    model_inv = load_json(os.path.join(PRISMA_OUT, "model-inventory.json"))
    dep_graph = load_json(os.path.join(PRISMA_OUT, "dependency-graph.json"))
    tenant_raw = load_json(os.path.join(PRISMA_OUT, "tenant-isolation-map.json"))
    relations = load_json(os.path.join(PRISMA_OUT, "relation-map.json"))

    snapshot_specs = extract_snapshot_delegates()
    covered_models = set()
    model_to_snapshot_key = {}
    for key, spec in snapshot_specs.items():
        for d in spec["delegates"]:
            # match case-insensitively against Prisma model names
            for m_name in model_inv.keys():
                if m_name.lower() == d.lower():
                    covered_models.add(m_name)
                    model_to_snapshot_key[m_name] = key

    local_tables = extract_local_tables()

    # 1. Refine domains, tiers, tenant isolation, sync classification
    refined_domains = {}
    refined_tiers = {}
    refined_sync = {}
    refined_tenant = resolve_indirect_tenant(tenant_raw, dep_graph)

    money_field_pattern = re.compile(r"(price|amount|total|subtotal|tax|discount|cost|fee|balance|salary|wage|revenue|profit|budget|rate|charge|deposit|refund|payout|earning)", re.I)

    prisma_to_local = {}
    sync_contracts = {}
    conflict_matrix = {}

    for model_name, m_data in sorted(model_inv.items()):
        fields = m_data["fields"]
        field_names = [f["name"] for f in fields]
        domain = classify_domain(model_name)
        tier, tier_reason = refine_offline_tier(model_name, domain, fields)

        refined_domains[model_name] = {
            "model": model_name,
            "primaryDomain": domain,
        }
        refined_tiers[model_name] = {
            "model": model_name,
            "tier": tier,
            "justification": tier_reason,
            "fieldCount": len(fields),
            "tenantIsolation": refined_tenant[model_name]["isolationLevel"],
            "requiredParents": dep_graph.get(model_name, {}).get("requiredParents", []),
            "coveredBySnapshot": model_name in covered_models,
            "snapshotKey": model_to_snapshot_key.get(model_name),
        }

        # Sync classification
        has_updated_at = "updatedAt" in field_names
        has_version = "version" in field_names
        if tier == "E":
            direction, strategy, conflict = "none", "cloud_only", "n/a"
        elif tier == "A":
            direction = "bidirectional"
            strategy = "delta_sync_with_outbox_idempotency"
            conflict = "field_merge_or_lww_with_server_stock_reconcile" if "stock" in model_name.lower() or "inventory" in model_name.lower() else "last_writer_wins_with_conflict_audit"
        elif tier == "B":
            direction = "cloud_to_local"
            strategy = "snapshot_and_delta_pull"
            conflict = "cloud_authoritative"
        elif tier == "C":
            direction = "local_to_cloud"
            strategy = "append_only_outbox"
            conflict = "append_only_no_overwrite"
        else:
            direction = "deferred_bidirectional"
            strategy = "lazy_snapshot_on_demand"
            conflict = "last_writer_wins"

        refined_sync[model_name] = {
            "model": model_name,
            "tier": tier,
            "direction": direction,
            "strategy": strategy,
            "conflictResolution": conflict,
            "hasUpdatedAt": has_updated_at,
            "hasVersionField": has_version,
        }

        # Identify money fields
        money_fields = [
            f["name"] for f in fields
            if f.get("isScalar") and f.get("type") in ("Float", "Int", "Decimal") and money_field_pattern.search(f["name"])
        ]

        # Local SQLite mapping
        dedicated_map = {
            "Product": "products",
            "Customer": "customers",
            "CustomerOrder": "orders",
            "InventoryLog": "inventory_movements",
            "Expense": "expenses",
            "Supplier": "suppliers",
            "StaffAttendanceRecord": "staff_attendance",
            "ServiceBooking": "bookings",
            "Booking": "bookings",
            "StudentFeeRecord": "fee_records",
            "ClinicalEncounter": "clinic_visits",
            "TableSession": "table_sessions",
            "GymCheckIn": "checkin_logs",
            "PropertyLease": "property_rent_receipts",
            "Company": "local_companies_cache",
            "User": "local_users_cache",
            "RegisteredDevice": "local_devices",
        }

        local_target = dedicated_map.get(model_name)
        storage_mode = "dedicated_sqlite_table" if local_target else ("cloud_only" if tier == "E" else "local_entities_json")
        collection_name = model_to_snapshot_key.get(model_name, model_name[0].lower() + model_name[1:] + "s")

        prisma_to_local[model_name] = {
            "prismaModel": model_name,
            "tier": tier,
            "domain": domain,
            "storageMode": storage_mode,
            "localTable": local_target if local_target else ("none" if tier == "E" else "local_entities"),
            "collectionName": collection_name if tier != "E" else None,
            "primaryKeyStrategy": "ObjectId_mapped_to_TEXT_with_loc_prefix_for_offline_creates",
            "moneyFieldsRequiringMinorUnits": money_fields,
            "syncDirection": direction,
            "conflictStrategy": conflict,
        }

        if tier != "E":
            sync_contracts[model_name] = {
                "model": model_name,
                "collectionName": collection_name,
                "entityType": f"ENTITY:{collection_name}" if model_name not in {"Customer", "CustomerOrder", "Product"} else model_name.upper(),
                "operations": {
                    "create": direction in ("bidirectional", "local_to_cloud", "deferred_bidirectional"),
                    "update": direction in ("bidirectional", "deferred_bidirectional"),
                    "delete": direction in ("bidirectional", "deferred_bidirectional"),
                    "pull": direction in ("bidirectional", "cloud_to_local", "deferred_bidirectional"),
                },
                "idempotencyKeyRequired": True,
                "tenantFilterField": (refined_tenant[model_name]["directOwnership"][0]["field"]
                                      if refined_tenant[model_name]["directOwnership"] else "companyId"),
            }
            conflict_matrix[model_name] = {
                "model": model_name,
                "tier": tier,
                "strategy": conflict,
                "requiresManualReviewQueue": tier == "A" and ("order" in model_name.lower() or "payment" in model_name.lower() or "inventory" in model_name.lower()),
            }

    # Save refined prisma files
    save_json(os.path.join(PRISMA_OUT, "business-domain-map.json"), refined_domains)
    save_json(os.path.join(PRISMA_OUT, "offline-classification.json"), refined_tiers)
    save_json(os.path.join(PRISMA_OUT, "sync-classification.json"), refined_sync)
    save_json(os.path.join(PRISMA_OUT, "tenant-isolation-map.json"), refined_tenant)

    # Save architecture deliverables
    save_json(os.path.join(ARCH_OUT, "prisma-to-local-mapping.json"), prisma_to_local)
    save_json(os.path.join(ARCH_OUT, "sync-contracts.json"), sync_contracts)
    save_json(os.path.join(ARCH_OUT, "conflict-resolution-matrix.json"), conflict_matrix)

    # 2. Build topologically ordered provisioning manifests per vertical
    # Topological sort on Tier A + B models
    ab_models = {m for m, c in refined_tiers.items() if c["tier"] in ("A", "B")}
    in_degree = {m: 0 for m in ab_models}
    adj = defaultdict(list)
    for m in ab_models:
        for p in dep_graph.get(m, {}).get("requiredParents", []):
            if p in ab_models and p != m:
                adj[p].append(m)
                in_degree[m] += 1

    q = deque(sorted([m for m, deg in in_degree.items() if deg == 0]))
    topo_order = []
    while q:
        curr = q.popleft()
        topo_order.append(curr)
        for nxt in sorted(adj[curr]):
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                q.append(nxt)
    # Append any cyclic leftovers
    for m in sorted(ab_models):
        if m not in topo_order:
            topo_order.append(m)

    verticals = defaultdict(list)
    for m in topo_order:
        dom = refined_domains[m]["primaryDomain"]
        verticals[dom].append({
            "model": m,
            "tier": refined_tiers[m]["tier"],
            "collectionName": prisma_to_local[m]["collectionName"],
            "requiredParents": dep_graph.get(m, {}).get("requiredParents", []),
            "coveredBySnapshot": refined_tiers[m]["coveredBySnapshot"],
        })

    save_json(os.path.join(ARCH_OUT, "provisioning-manifests.json"), {
        "totalTierABModels": len(ab_models),
        "topologicalBootstrapOrder": topo_order,
        "byDomain": dict(verticals),
    })

    # 3. Compute per-vertical Offline Coverage Score & Gap Analysis
    coverage_lines = [
        "# SalesmanPro Offline Architecture Coverage & Gap Report",
        "",
        f"**Total Prisma Models:** {len(model_inv)}  ",
        f"**Tier A (Essential):** {sum(1 for c in refined_tiers.values() if c['tier']=='A')}  ",
        f"**Tier B (Supporting/Config):** {sum(1 for c in refined_tiers.values() if c['tier']=='B')}  ",
        f"**Tier C (Historical/Audit):** {sum(1 for c in refined_tiers.values() if c['tier']=='C')}  ",
        f"**Tier D (Deferred):** {sum(1 for c in refined_tiers.values() if c['tier']=='D')}  ",
        f"**Tier E (Cloud-Only):** {sum(1 for c in refined_tiers.values() if c['tier']=='E')}  ",
        f"**Dedicated SQLite Tables:** {len(local_tables)}  ",
        f"**Snapshot Specs (`verticalSnapshotService.ts`):** {len(snapshot_specs)}  ",
        "",
        "## Per-Vertical Offline Coverage Score (Tier A + B Essential/Supporting Models)",
        "",
        "| Business Vertical | Tier A+B Models | Snapshot-Covered | Model Coverage % | Missing Critical Models (Top Gaps) |",
        "|---|---:|---:|---:|---|",
    ]

    gaps_by_domain = {}
    for dom in sorted(verticals.keys()):
        items = verticals[dom]
        total = len(items)
        covered = sum(1 for i in items if i["coveredBySnapshot"])
        pct = round((covered / total) * 100, 1) if total > 0 else 100.0
        missing = [i["model"] for i in items if not i["coveredBySnapshot"]]
        gaps_by_domain[dom] = missing
        top_missing = ", ".join(missing[:8]) + (f" (+{len(missing)-8} more)" if len(missing) > 8 else "")
        coverage_lines.append(f"| {dom} | {total} | {covered} | {pct}% | {top_missing or 'None'} |")

    # Relationship coverage check
    ab_rels = [r for r in relations if r["sourceModel"] in ab_models and r["targetModel"] in ab_models]
    covered_rels = [r for r in ab_rels if r["sourceModel"] in covered_models and r["targetModel"] in covered_models]
    rel_pct = round((len(covered_rels) / len(ab_rels)) * 100, 1) if ab_rels else 100.0

    coverage_lines.extend([
        "",
        "## Relationship & Financial Precision Audit",
        f"- **Tier A+B Inter-Model Relations:** {len(ab_rels)}",
        f"- **Relations with both endpoints in Snapshot Service:** {len(covered_rels)} ({rel_pct}%)",
        f"- **Models with Monetary Float/Decimal Fields needing Integer Minor-Unit Storage:** {sum(1 for m in prisma_to_local.values() if m['moneyFieldsRequiringMinorUnits'])}",
        "- **Local SQLite Financial Columns Currently `REAL`:** `products.selling_price/final_price/cost_price`, `orders.subtotal/discount_amount/tax_amount/total_amount`, `expenses.amount`, `fee_records.amount`, `property_rent_receipts.amount`",
        "",
        "## Priority Implementation Gaps Identified",
        "1. **Missing Tier A+B Models in `verticalSnapshotService.ts`:** Core operational models such as `Product`, `Customer`, `CustomerOrder`, `OrderItem`, `Variant`, `InventoryItem`, `InventoryLog`, `StockAllocation`, `StockTransfer`, `PaymentSettings`, `KraConfiguration`, `ETIMSInvoice`, `StudentAcademicLevel`, `StudentFeeRecord`, `FeeStructure`, `FeeStructureItem`, `Patient`, `Appointment`, `HostelRoom`, `HostelAllocation`, `TableSession`, `StorePrinter`, `StorePrinterAssignment`, `CreditTransaction`, `CustomerCreditAccount` need explicit snapshot/delta specs or verified coverage.",
        "2. **Financial Precision (`LocalDatabaseSchema.cs`):** Add `*_minor INTEGER` columns in Migration 9 for `products`, `orders`, `expenses`, `fee_records`, and `property_rent_receipts` so offline totals use exact integer minor units (cents/kobo).",
        "3. **Schema Drift Protection:** Add automated CI/script check comparing `prisma/schema.prisma` against `verticalSnapshotService.ts` and `prisma-to-local-mapping.json`.",
    ])

    with open(os.path.join(ARCH_OUT, "schema-coverage-report.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(coverage_lines))

    print("Refinement complete!")
    print(f"Snapshot-covered models: {len(covered_models)} / {len(ab_models)} Tier A+B")
    print(f"Relationship coverage: {rel_pct}%")


if __name__ == "__main__":
    main()
