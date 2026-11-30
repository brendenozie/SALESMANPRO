#!/usr/bin/env python3
"""
Prisma Schema Parser for SalesmanPro Offline Architecture Audit.
Extracts models, enums, relations, indexes, tenant ownership, and dependency graphs
from the Prisma schema file and outputs structured JSON + Markdown deliverables.
"""

import re
import json
import sys
import os
from collections import defaultdict
from pathlib import Path

SCHEMA_PATH = r"c:\Users\Brenden\Desktop\SalesForce\SalesMan\prisma\schema.prisma"
OUTPUT_DIR = r"c:\Users\Brenden\Desktop\SalesForce\SalesMan\docs\offline-architecture\prisma"

def parse_schema(text):
    """Parse the full Prisma schema text into models, enums, types, and datasource/generator blocks."""
    models = {}
    enums = {}
    types = {}
    
    # Patterns
    block_pattern = re.compile(
        r'(model|enum|type)\s+(\w+)\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}',
        re.MULTILINE
    )
    
    # More robust: parse character by character for nested braces
    pos = 0
    while pos < len(text):
        # Find next block declaration
        m = re.search(r'\b(model|enum|type)\s+(\w+)\s*\{', text[pos:])
        if not m:
            break
        
        block_type = m.group(1)
        block_name = m.group(2)
        start = pos + m.end()  # position after opening {
        
        # Find matching closing brace
        depth = 1
        i = start
        while i < len(text) and depth > 0:
            if text[i] == '{':
                depth += 1
            elif text[i] == '}':
                depth -= 1
            i += 1
        
        body = text[start:i-1]
        pos = i
        
        if block_type == 'model':
            models[block_name] = parse_model_body(block_name, body)
        elif block_type == 'enum':
            enums[block_name] = parse_enum_body(block_name, body)
        elif block_type == 'type':
            types[block_name] = parse_model_body(block_name, body)  # composite types
    
    return models, enums, types


def parse_model_body(model_name, body):
    """Parse a model body into fields, indexes, etc."""
    fields = []
    indexes = []
    unique_constraints = []
    block_attrs = []
    
    for line in body.split('\n'):
        line = line.strip()
        if not line or line.startswith('//'):
            continue
        
        # Block-level attributes: @@index, @@unique, @@map, @@id
        if line.startswith('@@'):
            block_attrs.append(line)
            # Parse index
            idx_match = re.match(r'@@(index|unique|id)\s*\(\s*\[([^\]]*)\]', line)
            if idx_match:
                idx_type = idx_match.group(1)
                idx_fields_str = idx_match.group(2)
                idx_fields = [f.strip() for f in idx_fields_str.split(',')]
                name_match = re.search(r'name:\s*"([^"]*)"', line)
                map_match = re.search(r'map:\s*"([^"]*)"', line)
                entry = {
                    "type": idx_type,
                    "fields": idx_fields,
                }
                if name_match:
                    entry["name"] = name_match.group(1)
                if map_match:
                    entry["map"] = map_match.group(1)
                if idx_type == 'unique':
                    unique_constraints.append(entry)
                else:
                    indexes.append(entry)
            continue
        
        # Field definition
        field = parse_field(line)
        if field:
            fields.append(field)
    
    return {
        "name": model_name,
        "fields": fields,
        "indexes": indexes,
        "uniqueConstraints": unique_constraints,
        "blockAttributes": block_attrs,
    }


def parse_field(line):
    """Parse a single field definition line."""
    # Skip block attributes
    if line.startswith('@@'):
        return None
    
    # Match: fieldName  Type  @attributes...
    # Handle optional (?) and array ([]) types
    m = re.match(r'^(\w+)\s+([\w\[\]?]+(?:\?)?)\s*(.*)?$', line)
    if not m:
        return None
    
    name = m.group(1)
    raw_type = m.group(2)
    attrs_str = m.group(3) or ""
    
    # Parse type
    is_list = raw_type.endswith('[]')
    is_optional = raw_type.endswith('?')
    base_type = raw_type.replace('[]', '').replace('?', '')
    
    # Parse attributes
    attributes = []
    is_id = '@id' in attrs_str
    is_unique = '@unique' in attrs_str
    has_default = '@default' in attrs_str
    is_relation = '@relation' in attrs_str
    db_type = None
    map_name = None
    default_value = None
    relation_info = None
    
    # Extract @map
    map_match = re.search(r'@map\("([^"]*)"\)', attrs_str)
    if map_match:
        map_name = map_match.group(1)
    
    # Extract @db.X
    db_match = re.search(r'@db\.(\w+)', attrs_str)
    if db_match:
        db_type = db_match.group(1)
    
    # Extract @default(...)
    def_match = re.search(r'@default\(([^)]*)\)', attrs_str)
    if def_match:
        default_value = def_match.group(1)
    
    # Extract @relation
    if is_relation:
        rel_match = re.search(r'@relation\(([^)]*(?:\([^)]*\)[^)]*)*)\)', attrs_str)
        if rel_match:
            rel_body = rel_match.group(1)
            relation_info = {}
            # name
            rel_name = re.search(r'name:\s*"([^"]*)"', rel_body)
            if not rel_name:
                # unnamed relation - check for first string
                rel_name = re.search(r'"([^"]*)"', rel_body)
            if rel_name:
                relation_info["name"] = rel_name.group(1)
            # fields
            fields_match = re.search(r'fields:\s*\[([^\]]*)\]', rel_body)
            if fields_match:
                relation_info["fields"] = [f.strip() for f in fields_match.group(1).split(',')]
            # references
            refs_match = re.search(r'references:\s*\[([^\]]*)\]', rel_body)
            if refs_match:
                relation_info["references"] = [f.strip() for f in refs_match.group(1).split(',')]
    
    # Determine if this is a relation field (type refers to another model)
    is_scalar = base_type in {
        'String', 'Int', 'Float', 'Boolean', 'DateTime', 'Json', 'Bytes', 'BigInt', 'Decimal'
    }
    
    return {
        "name": name,
        "type": base_type,
        "rawType": raw_type,
        "isList": is_list,
        "isOptional": is_optional,
        "isId": is_id,
        "isUnique": is_unique,
        "hasDefault": has_default,
        "defaultValue": default_value,
        "isRelation": is_relation or (not is_scalar and not is_list and base_type not in {'String', 'Int', 'Float', 'Boolean', 'DateTime', 'Json', 'Bytes', 'BigInt', 'Decimal'}),
        "isScalar": is_scalar,
        "dbType": db_type,
        "mapName": map_name,
        "relationInfo": relation_info,
        "rawAttributes": attrs_str.strip() if attrs_str.strip() else None,
    }


def build_enum_inventory(enums):
    """Build structured enum inventory."""
    result = {}
    for name, data in enums.items():
        result[name] = {
            "name": name,
            "values": data.get("values", []),
            "valueCount": len(data.get("values", [])),
        }
    return result


def parse_enum_body(enum_name, body):
    """Parse enum body into values."""
    values = []
    for line in body.split('\n'):
        line = line.strip()
        if not line or line.startswith('//') or line.startswith('@@'):
            continue
        # Enum value is just a word
        m = re.match(r'^(\w+)', line)
        if m:
            values.append(m.group(1))
    return {"name": enum_name, "values": values}


def build_relation_map(models):
    """Build a complete relation map showing all inter-model relationships."""
    relations = []
    for model_name, model_data in models.items():
        for field in model_data["fields"]:
            if field.get("isRelation") or field.get("relationInfo"):
                target_type = field["type"]
                rel = {
                    "sourceModel": model_name,
                    "fieldName": field["name"],
                    "targetModel": target_type,
                    "isList": field["isList"],
                    "isOptional": field["isOptional"],
                    "cardinality": "many" if field["isList"] else ("optional" if field["isOptional"] else "required"),
                }
                if field.get("relationInfo"):
                    rel["relationInfo"] = field["relationInfo"]
                relations.append(rel)
    return relations


def build_dependency_graph(models, relations):
    """Build a dependency graph - which models REQUIRE other models to function."""
    graph = {}
    for model_name in models:
        graph[model_name] = {
            "requiredParents": [],
            "optionalParents": [],
            "requiredChildren": [],
            "optionalChildren": [],
            "manyToMany": [],
        }
    
    for rel in relations:
        src = rel["sourceModel"]
        tgt = rel["targetModel"]
        if src not in graph or tgt not in graph:
            continue
        
        if rel["isList"]:
            # This model has many of target - target is a child
            graph[src]["optionalChildren"].append(tgt)
        elif not rel["isOptional"]:
            # Required single reference - this is a required parent
            graph[src]["requiredParents"].append(tgt)
        else:
            # Optional single reference
            graph[src]["optionalParents"].append(tgt)
    
    # Deduplicate
    for m in graph:
        for key in graph[m]:
            graph[m][key] = sorted(set(graph[m][key]))
    
    return graph


def detect_tenant_ownership(models):
    """Classify tenant isolation strategy for each model."""
    tenant_map = {}
    
    tenant_field_patterns = {
        "companyId": "company",
        "tenantId": "tenant",
        "storeId": "store",
        "schoolId": "school",
        "clinicId": "clinic",
        "restaurantId": "restaurant",
        "hotelId": "hotel",
        "gymId": "gym",
        "propertyId": "property",
        "organizationId": "organization",
        "userId": "user",
    }
    
    for model_name, model_data in models.items():
        field_names = {f["name"] for f in model_data["fields"]}
        
        ownership = {
            "model": model_name,
            "directOwnership": [],
            "indirectOwnership": [],
            "isolationLevel": "unknown",
        }
        
        for field_pattern, label in tenant_field_patterns.items():
            if field_pattern in field_names:
                ownership["directOwnership"].append({
                    "field": field_pattern,
                    "type": label,
                })
        
        # Determine isolation level
        direct_types = {o["type"] for o in ownership["directOwnership"]}
        if "company" in direct_types and "store" in direct_types:
            ownership["isolationLevel"] = "store"
        elif "company" in direct_types:
            ownership["isolationLevel"] = "company"
        elif "store" in direct_types:
            ownership["isolationLevel"] = "store"
        elif "school" in direct_types:
            ownership["isolationLevel"] = "school"
        elif "clinic" in direct_types:
            ownership["isolationLevel"] = "clinic"
        elif "restaurant" in direct_types:
            ownership["isolationLevel"] = "restaurant"
        elif "hotel" in direct_types:
            ownership["isolationLevel"] = "hotel"
        elif "gym" in direct_types:
            ownership["isolationLevel"] = "gym"
        elif "property" in direct_types:
            ownership["isolationLevel"] = "property"
        elif "user" in direct_types:
            ownership["isolationLevel"] = "user"
        elif len(ownership["directOwnership"]) == 0:
            ownership["isolationLevel"] = "global_or_indirect"
        
        tenant_map[model_name] = ownership
    
    return tenant_map


def classify_offline(models, dep_graph, tenant_map, enums):
    """
    Classify each model into offline tiers:
    A - Essential operational (required for daily operations)
    B - Supporting/configuration (settings, categories, templates)
    C - Historical/reporting (past records, analytics)
    D - Deferred (can sync later, not needed immediately)
    E - Cloud-only (admin, billing, platform-level)
    """
    # Heuristic classification based on model names and characteristics
    classification = {}
    
    # Keywords for classification
    tier_a_keywords = [
        'product', 'sale', 'order', 'customer', 'payment', 'invoice',
        'inventory', 'stock', 'cart', 'checkout', 'receipt', 'transaction',
        'booking', 'appointment', 'reservation', 'session', 'table',
        'patient', 'visit', 'prescription', 'student', 'enrollment',
        'fee', 'attendance', 'staff', 'employee', 'shift',
        'tenant', 'room', 'checkin', 'checkout', 'member', 'subscription',
    ]
    tier_b_keywords = [
        'category', 'setting', 'config', 'preference', 'template',
        'tax', 'discount', 'coupon', 'unit', 'currency', 'paymentmethod',
        'role', 'permission', 'store', 'company', 'branch', 'location',
        'department', 'class', 'grade', 'subject', 'term', 'semester',
        'menu', 'service', 'amenity', 'facility', 'tier',
    ]
    tier_c_keywords = [
        'report', 'analytics', 'log', 'audit', 'history', 'archive',
        'summary', 'statistic', 'metric', 'dashboard',
    ]
    tier_d_keywords = [
        'notification', 'message', 'email', 'sms', 'chat', 'comment',
        'review', 'rating', 'feedback', 'survey', 'campaign',
        'media', 'image', 'file', 'document', 'attachment',
    ]
    tier_e_keywords = [
        'migration', 'webhook', 'apikey', 'token', 'oauth',
        'billing', 'plan', 'subscription_plan', 'platform', 'admin',
        'cron', 'job', 'queue', 'worker', 'integration',
    ]
    
    for model_name in models:
        name_lower = model_name.lower()
        
        tier = "D"  # default
        justification = "Default classification - requires manual review"
        
        for kw in tier_a_keywords:
            if kw in name_lower:
                tier = "A"
                justification = f"Core operational model (matched: {kw})"
                break
        
        if tier != "A":
            for kw in tier_b_keywords:
                if kw in name_lower:
                    tier = "B"
                    justification = f"Supporting/configuration model (matched: {kw})"
                    break
        
        if tier not in ("A", "B"):
            for kw in tier_e_keywords:
                if kw in name_lower:
                    tier = "E"
                    justification = f"Cloud-only/platform model (matched: {kw})"
                    break
        
        if tier not in ("A", "B", "E"):
            for kw in tier_c_keywords:
                if kw in name_lower:
                    tier = "C"
                    justification = f"Historical/reporting model (matched: {kw})"
                    break
        
        if tier not in ("A", "B", "C", "E"):
            for kw in tier_d_keywords:
                if kw in name_lower:
                    tier = "D"
                    justification = f"Deferred sync model (matched: {kw})"
                    break
        
        # Count fields and relations for context
        field_count = len(models[model_name]["fields"])
        relation_count = sum(1 for f in models[model_name]["fields"] if f.get("isRelation") or f.get("relationInfo"))
        
        classification[model_name] = {
            "model": model_name,
            "tier": tier,
            "justification": justification,
            "fieldCount": field_count,
            "relationCount": relation_count,
            "tenantIsolation": tenant_map.get(model_name, {}).get("isolationLevel", "unknown"),
            "requiredParents": dep_graph.get(model_name, {}).get("requiredParents", []),
        }
    
    return classification


def classify_sync(models, offline_class):
    """Classify sync direction and strategy for each model."""
    sync_map = {}
    
    for model_name, model_data in models.items():
        tier = offline_class.get(model_name, {}).get("tier", "D")
        field_names = {f["name"] for f in model_data["fields"]}
        
        # Determine sync direction
        if tier == "E":
            direction = "none"
            strategy = "cloud_only"
        elif tier == "A":
            # Operational models: bidirectional
            direction = "bidirectional"
            strategy = "last_writer_wins_with_conflict_queue"
        elif tier == "B":
            # Config: mostly cloud-to-local
            direction = "cloud_to_local"
            strategy = "cloud_authoritative"
        elif tier == "C":
            # Historical: local-to-cloud (created locally, pushed up)
            direction = "local_to_cloud"
            strategy = "append_only"
        else:
            direction = "deferred_bidirectional"
            strategy = "batched_sync"
        
        # Check for timestamps
        has_updated_at = "updatedAt" in field_names
        has_created_at = "createdAt" in field_names
        
        sync_map[model_name] = {
            "model": model_name,
            "tier": tier,
            "direction": direction,
            "strategy": strategy,
            "hasUpdatedAt": has_updated_at,
            "hasCreatedAt": has_created_at,
            "conflictResolution": "last_writer_wins" if direction == "bidirectional" else ("cloud_wins" if direction == "cloud_to_local" else "local_wins"),
        }
    
    return sync_map


def detect_business_domain(models):
    """Map each model to its business domain/vertical."""
    domain_map = {}
    
    domain_keywords = {
        "retail": ["product", "inventory", "stock", "cart", "checkout", "sale", "order", "receipt", "pos", "barcode", "sku", "warehouse", "supplier", "purchase"],
        "restaurant": ["menu", "table", "kitchen", "recipe", "ingredient", "dining", "reservation", "waiter", "food", "dish", "restaurant"],
        "education": ["student", "teacher", "class", "grade", "subject", "term", "semester", "exam", "assignment", "enrollment", "school", "lesson", "curriculum", "timetable", "fee"],
        "healthcare": ["patient", "doctor", "clinic", "prescription", "diagnosis", "treatment", "appointment", "medical", "health", "nurse", "ward", "pharmacy", "lab"],
        "hospitality": ["hotel", "room", "guest", "checkin", "checkout", "housekeeping", "amenity", "accommodation", "booking", "reservation"],
        "fitness": ["gym", "workout", "exercise", "trainer", "membership", "fitness", "class"],
        "property": ["property", "tenant", "rent", "lease", "landlord", "unit", "maintenance", "building"],
        "services": ["service", "appointment", "booking", "scheduling"],
        "finance": ["payment", "invoice", "tax", "discount", "coupon", "expense", "salary", "payroll", "account", "ledger", "transaction", "wallet", "mpesa"],
        "hr": ["staff", "employee", "attendance", "shift", "leave", "payroll", "department", "role"],
        "crm": ["customer", "contact", "lead", "communication", "campaign", "loyalty", "reward", "feedback", "review"],
        "platform": ["company", "store", "user", "auth", "permission", "setting", "config", "notification", "integration", "webhook", "api", "migration", "log"],
    }
    
    for model_name in models:
        name_lower = model_name.lower()
        matched_domains = []
        
        for domain, keywords in domain_keywords.items():
            for kw in keywords:
                if kw in name_lower:
                    matched_domains.append(domain)
                    break
        
        if not matched_domains:
            matched_domains = ["unclassified"]
        
        domain_map[model_name] = {
            "model": model_name,
            "primaryDomain": matched_domains[0],
            "allDomains": list(set(matched_domains)),
        }
    
    return domain_map


def generate_model_inventory_md(models, enums, offline_class, tenant_map, domain_map):
    """Generate a human-readable markdown inventory."""
    lines = []
    lines.append("# SalesmanPro Prisma Model Inventory\n")
    lines.append(f"**Total Models:** {len(models)}  ")
    lines.append(f"**Total Enums:** {len(enums)}  ")
    lines.append(f"**Generated by:** parse-prisma-schema.py\n")
    
    # Summary by tier
    tier_counts = defaultdict(int)
    for m, c in offline_class.items():
        tier_counts[c["tier"]] += 1
    
    lines.append("## Classification Summary\n")
    lines.append("| Tier | Description | Count |")
    lines.append("|------|-------------|-------|")
    lines.append(f"| A | Essential Operational | {tier_counts.get('A', 0)} |")
    lines.append(f"| B | Supporting/Configuration | {tier_counts.get('B', 0)} |")
    lines.append(f"| C | Historical/Reporting | {tier_counts.get('C', 0)} |")
    lines.append(f"| D | Deferred | {tier_counts.get('D', 0)} |")
    lines.append(f"| E | Cloud-Only | {tier_counts.get('E', 0)} |")
    lines.append("")
    
    # Summary by domain
    domain_counts = defaultdict(int)
    for m, d in domain_map.items():
        domain_counts[d["primaryDomain"]] += 1
    
    lines.append("## Domain Summary\n")
    lines.append("| Domain | Count |")
    lines.append("|--------|-------|")
    for domain in sorted(domain_counts.keys()):
        lines.append(f"| {domain} | {domain_counts[domain]} |")
    lines.append("")
    
    # Full model list
    lines.append("## All Models\n")
    lines.append("| Model | Fields | Relations | Tier | Domain | Tenant Isolation |")
    lines.append("|-------|--------|-----------|------|--------|------------------|")
    
    for model_name in sorted(models.keys()):
        m = models[model_name]
        c = offline_class.get(model_name, {})
        d = domain_map.get(model_name, {})
        t = tenant_map.get(model_name, {})
        
        field_count = len(m["fields"])
        rel_count = sum(1 for f in m["fields"] if f.get("isRelation") or f.get("relationInfo"))
        
        lines.append(
            f"| {model_name} | {field_count} | {rel_count} | "
            f"{c.get('tier', '?')} | {d.get('primaryDomain', '?')} | "
            f"{t.get('isolationLevel', '?')} |"
        )
    
    lines.append("")
    
    # Enum summary
    lines.append("## All Enums\n")
    lines.append("| Enum | Values |")
    lines.append("|------|--------|")
    for enum_name in sorted(enums.keys()):
        e = enums[enum_name]
        lines.append(f"| {enum_name} | {len(e['values'])} |")
    
    return "\n".join(lines)


def main():
    print("Reading Prisma schema...")
    with open(SCHEMA_PATH, 'r', encoding='utf-8') as f:
        text = f.read()
    
    print(f"Schema size: {len(text)} bytes")
    
    print("Parsing models, enums, and types...")
    models, enums, types = parse_schema(text)
    print(f"Found {len(models)} models, {len(enums)} enums, {len(types)} composite types")
    
    print("Building relation map...")
    relations = build_relation_map(models)
    print(f"Found {len(relations)} relations")
    
    print("Building dependency graph...")
    dep_graph = build_dependency_graph(models, relations)
    
    print("Detecting tenant ownership...")
    tenant_map = detect_tenant_ownership(models)
    
    print("Classifying models for offline use...")
    offline_class = classify_offline(models, dep_graph, tenant_map, enums)
    
    print("Classifying sync strategies...")
    sync_class = classify_sync(models, offline_class)
    
    print("Detecting business domains...")
    domain_map = detect_business_domain(models)
    
    # Prepare output directory
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    
    # 1. Model inventory (JSON)
    model_inv = {}
    for name, data in models.items():
        model_inv[name] = {
            "name": name,
            "fieldCount": len(data["fields"]),
            "fields": data["fields"],
            "indexes": data["indexes"],
            "uniqueConstraints": data["uniqueConstraints"],
            "blockAttributes": data["blockAttributes"],
        }
    
    with open(os.path.join(OUTPUT_DIR, "model-inventory.json"), 'w', encoding='utf-8') as f:
        json.dump(model_inv, f, indent=2, default=str)
    print(f"Wrote model-inventory.json ({len(model_inv)} models)")
    
    # 2. Enum inventory
    enum_inv = build_enum_inventory(enums)
    with open(os.path.join(OUTPUT_DIR, "enum-inventory.json"), 'w', encoding='utf-8') as f:
        json.dump(enum_inv, f, indent=2)
    print(f"Wrote enum-inventory.json ({len(enum_inv)} enums)")
    
    # 3. Relation map
    with open(os.path.join(OUTPUT_DIR, "relation-map.json"), 'w', encoding='utf-8') as f:
        json.dump(relations, f, indent=2)
    print(f"Wrote relation-map.json ({len(relations)} relations)")
    
    # 4. Dependency graph
    with open(os.path.join(OUTPUT_DIR, "dependency-graph.json"), 'w', encoding='utf-8') as f:
        json.dump(dep_graph, f, indent=2)
    print(f"Wrote dependency-graph.json ({len(dep_graph)} models)")
    
    # 5. Tenant isolation map
    with open(os.path.join(OUTPUT_DIR, "tenant-isolation-map.json"), 'w', encoding='utf-8') as f:
        json.dump(tenant_map, f, indent=2)
    print(f"Wrote tenant-isolation-map.json ({len(tenant_map)} models)")
    
    # 6. Offline classification
    with open(os.path.join(OUTPUT_DIR, "offline-classification.json"), 'w', encoding='utf-8') as f:
        json.dump(offline_class, f, indent=2)
    print(f"Wrote offline-classification.json ({len(offline_class)} models)")
    
    # 7. Sync classification
    with open(os.path.join(OUTPUT_DIR, "sync-classification.json"), 'w', encoding='utf-8') as f:
        json.dump(sync_class, f, indent=2)
    print(f"Wrote sync-classification.json ({len(sync_class)} models)")
    
    # 8. Business domain map
    with open(os.path.join(OUTPUT_DIR, "business-domain-map.json"), 'w', encoding='utf-8') as f:
        json.dump(domain_map, f, indent=2)
    print(f"Wrote business-domain-map.json ({len(domain_map)} models)")
    
    # 9. Composite types (bonus)
    if types:
        with open(os.path.join(OUTPUT_DIR, "composite-types.json"), 'w', encoding='utf-8') as f:
            json.dump({n: {"name": n, "fields": d["fields"]} for n, d in types.items()}, f, indent=2, default=str)
        print(f"Wrote composite-types.json ({len(types)} types)")
    
    # 10. Markdown inventory
    md_content = generate_model_inventory_md(models, enums, offline_class, tenant_map, domain_map)
    with open(os.path.join(OUTPUT_DIR, "model-inventory.md"), 'w', encoding='utf-8') as f:
        f.write(md_content)
    print("Wrote model-inventory.md")
    
    # Print summary stats
    print("\n" + "="*60)
    print("PRISMA SCHEMA AUDIT SUMMARY")
    print("="*60)
    print(f"Models:              {len(models)}")
    print(f"Enums:               {len(enums)}")
    print(f"Composite Types:     {len(types)}")
    print(f"Relations:           {len(relations)}")
    
    tier_counts = defaultdict(int)
    for c in offline_class.values():
        tier_counts[c["tier"]] += 1
    print(f"\nOffline Classification:")
    for tier in ['A', 'B', 'C', 'D', 'E']:
        print(f"  Tier {tier}: {tier_counts.get(tier, 0)}")
    
    domain_counts = defaultdict(int)
    for d in domain_map.values():
        domain_counts[d["primaryDomain"]] += 1
    print(f"\nBusiness Domains:")
    for domain in sorted(domain_counts.keys()):
        print(f"  {domain}: {domain_counts[domain]}")
    
    tenant_counts = defaultdict(int)
    for t in tenant_map.values():
        tenant_counts[t["isolationLevel"]] += 1
    print(f"\nTenant Isolation Levels:")
    for level in sorted(tenant_counts.keys()):
        print(f"  {level}: {tenant_counts[level]}")
    
    print(f"\nAll files written to: {OUTPUT_DIR}")
    print("DONE")


if __name__ == "__main__":
    main()
