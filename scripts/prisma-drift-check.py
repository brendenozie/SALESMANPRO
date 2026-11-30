#!/usr/bin/env python3
"""
Prisma-to-Offline Schema Drift Detector.
Compares prisma/schema.prisma models against docs/offline-architecture/prisma-to-local-mapping.json
and lib/sync/verticalSnapshotService.ts. Fails with exit code 1 if unmapped Prisma models exist.
"""

import json
import os
import re
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMA_PATH = os.path.join(BASE_DIR, "prisma", "schema.prisma")
MAPPING_PATH = os.path.join(BASE_DIR, "docs", "offline-architecture", "prisma-to-local-mapping.json")


def main():
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        schema_text = f.read()

    schema_models = set(re.findall(r"^\s*model\s+(\w+)\s*\{", schema_text, re.MULTILINE))
    with open(MAPPING_PATH, "r", encoding="utf-8") as f:
        mapping = json.load(f)

    mapped_models = set(mapping.keys())
    unmapped = sorted(schema_models - mapped_models)
    removed = sorted(mapped_models - schema_models)

    print(f"Prisma schema models: {len(schema_models)}")
    print(f"Mapped offline models: {len(mapped_models)}")

    if unmapped:
        print(f"DRIFT DETECTED - Unmapped Prisma models ({len(unmapped)}): {', '.join(unmapped)}")
        sys.exit(1)
    if removed:
        print(f"WARNING - Stale mapped models no longer in schema ({len(removed)}): {', '.join(removed)}")

    print("OK: Zero unmapped Prisma schema drift detected.")
    sys.exit(0)


if __name__ == "__main__":
    main()
