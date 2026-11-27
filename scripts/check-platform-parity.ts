/**
 * scripts/check-platform-parity.ts
 *
 * Verifies cross-platform parity between SalesmanPro Web/Cloud,
 * SalesmanPro Desktop (Offline-First Runtime), and Ghuba Flutter Mobile App.
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

interface ParityManifest {
  manifestVersion: string;
  syncProtocolVersion: number;
  desktopRepoPath: string;
  ghubaFlutterMode: string;
  release1Entities: Array<{
    entityType: string;
    prismaModels: string[];
    sqliteTable: string;
    desktopLocalApi: string;
    ghubaMarketplaceImpact: boolean;
  }>;
  ghubaMarketplaceWatchedPrefixes: string[];
  desktopWatchedPrefixes: string[];
}

function main() {
  const manifestPath = path.join(process.cwd(), "contracts", "platform-parity-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    console.error("[PARITY_ERROR] Missing contracts/platform-parity-manifest.json");
    process.exit(1);
  }

  const manifest: ParityManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const rulePath = path.join(process.cwd(), ".agents", "rules", "cross-platform-parity.md");
  if (!fs.existsSync(rulePath)) {
    console.error("[PARITY_ERROR] Missing .agents/rules/cross-platform-parity.md");
    process.exit(1);
  }

  let changedFiles: string[] = [];
  try {
    const out = execSync("git status --porcelain", { encoding: "utf8" });
    changedFiles = out
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.slice(3).trim().replace(/\\/g, "/"));
  } catch {
    changedFiles = [];
  }

  const desktopImpacted = changedFiles.filter((f) =>
    manifest.desktopWatchedPrefixes.some((prefix) => f.startsWith(prefix))
  );
  const ghubaImpacted = changedFiles.filter((f) =>
    manifest.ghubaMarketplaceWatchedPrefixes.some((prefix) => f.startsWith(prefix))
  );

  console.log("=== SalesmanPro Cross-Platform Parity Audit ===");
  console.log(`Manifest v${manifest.manifestVersion} | Sync Protocol v${manifest.syncProtocolVersion}`);
  console.log(`Tracked R1 Synced Entities: ${manifest.release1Entities.length}`);
  console.log(`Desktop Repo Configured: ${manifest.desktopRepoPath} (${fs.existsSync(manifest.desktopRepoPath) ? "FOUND" : "NOT FOUND"})`);

  if (desktopImpacted.length > 0) {
    console.log(`\n[DESKTOP PARITY NOTICE] ${desktopImpacted.length} desktop-impacting web file(s) modified:`);
    desktopImpacted.forEach((f) => console.log(`  - ${f}`));
    console.log("  -> Verify SQLCipher migrations, C# Local API, and SyncEngineWorker in SalesmanProDesktop.");
  }

  if (ghubaImpacted.length > 0) {
    console.log(`\n[GHUBA FLUTTER PARITY NOTICE] ${ghubaImpacted.length} Ghuba Marketplace file(s) modified:`);
    ghubaImpacted.forEach((f) => console.log(`  - ${f}`));
    console.log("  -> Verify backward compatibility and update Ghuba Flutter Mobile App contracts.");
  }

  console.log("\n[OK] Cross-platform parity governance check completed.");
}

main();
