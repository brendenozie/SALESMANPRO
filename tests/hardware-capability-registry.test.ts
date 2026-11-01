/**
 * tests/hardware-capability-registry.test.ts
 *
 * Automated Acceptance Test Suite for the SalesmanPro Central Hardware Capability Registry:
 * 1. Multi-Device Registration & Capability Inference (Printer, Scale, Scanner, Drawer, CFD)
 * 2. Tenant & Store Boundary Isolation (Strict multi-tenancy enforcement)
 * 3. Station-Level & Location Capability Resolution
 * 4. Cross-Platform Filtering (Web vs Desktop WPF vs Android)
 * 5. Device Operational State Transitions & Error Recovery
 * 6. Business Module Entitlement & Discovery (POS, Inventory, Billing, KDS)
 * 7. Default Device Resolution & Failover
 * 8. Real-time Event Subscription Bus
 */

import assert from "node:assert/strict";
import {
  hardwareCapabilityRegistry,
  inferCapabilitiesForDevice,
  inferAuthorizedModules,
  RegisteredHardwareDevice,
} from "../lib/devices/hardwareCapabilityRegistry";

async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`  ✓ [PASS] ${name}`);
  } catch (err: any) {
    console.error(`  ✗ [FAIL] ${name}:`, err.message);
    throw err;
  }
}

async function runRegistryTests() {
  console.log("\n=======================================================");
  console.log(" SalesmanPro Hardware Capability Registry Test Suite  ");
  console.log("=======================================================\n");

  hardwareCapabilityRegistry.reset();

  const TENANT_A = "company_tenant_alpha_67253";
  const TENANT_B = "company_tenant_beta_98124";
  const STORE_A1 = "store_nairobi_cbd";
  const STORE_A2 = "store_westlands_branch";
  const STATION_01 = "POS-STATION-01";
  const STATION_02 = "POS-STATION-02";

  // -----------------------------------------------------------------------------
  // 1. CAPABILITY & MODULE INFERENCE
  // -----------------------------------------------------------------------------
  console.log("▶ 1. Capability & Module Inference");

  await check("Thermal 80mm printer with cutter infers receipts, KOT, and drawer kick", () => {
    const caps = inferCapabilitiesForDevice("PRINTER", {
      paperWidth: "80mm",
      autoCut: true,
      openCashDrawer: true,
    });
    assert.ok(caps.includes("PRINT_RECEIPT"));
    assert.ok(caps.includes("PRINT_KITCHEN_ORDER"));
    assert.ok(caps.includes("CASH_DRAWER_KICK"));
    assert.ok(!caps.includes("PRINT_INVOICE"));

    const modules = inferAuthorizedModules(caps);
    assert.ok(modules.includes("POS_CHECKOUT"));
    assert.ok(modules.includes("POS_RESTAURANT_KDS"));
  });

  await check("A4 office printer infers formal commercial invoice printing", () => {
    const caps = inferCapabilitiesForDevice("PRINTER", {
      paperWidth: "A4",
      autoCut: false,
      openCashDrawer: false,
    });
    assert.ok(caps.includes("PRINT_INVOICE"));
    assert.ok(!caps.includes("PRINT_RECEIPT"));

    const modules = inferAuthorizedModules(caps);
    assert.ok(modules.includes("BILLING_INVOICES"));
  });

  await check("Digital counter scale infers continuous weighing and tare calibration", () => {
    const caps = inferCapabilitiesForDevice("SCALE");
    assert.deepEqual(caps, ["SCALE_WEIGH", "SCALE_TARE"]);

    const modules = inferAuthorizedModules(caps);
    assert.ok(modules.includes("POS_CHECKOUT"));
    assert.ok(modules.includes("INVENTORY_MANAGEMENT"));
  });

  await check("Barcode scanner gun infers barcode wedge across POS and Inventory", () => {
    const caps = inferCapabilitiesForDevice("SCANNER");
    assert.ok(caps.includes("SCAN_BARCODE"));

    const modules = inferAuthorizedModules(caps);
    assert.ok(modules.includes("POS_CHECKOUT"));
    assert.ok(modules.includes("INVENTORY_MANAGEMENT"));
    assert.ok(modules.includes("INVENTORY_STOCK_AUDIT"));
    assert.ok(modules.includes("INVENTORY_STOCK_TRANSFER"));
  });

  // -----------------------------------------------------------------------------
  // 2. DEVICE REGISTRATION & REGISTRY LIFECYCLE
  // -----------------------------------------------------------------------------
  console.log("\n▶ 2. Device Registration & Registry Lifecycle");

  const printer1 = hardwareCapabilityRegistry.registerDevice({
    id: "PRINTER_NAIROBI_COUNTER_1",
    companyId: TENANT_A,
    storeId: STORE_A1,
    stationId: STATION_01,
    name: "Epson TM-T20III Thermal Receipt",
    category: "PRINTER",
    connectionType: "USB",
    address: "USB_04B80E15",
    supportedPlatforms: ["DESKTOP", "ANDROID"],
    capabilities: ["PRINT_RECEIPT", "CASH_DRAWER_KICK"],
    authorizedModules: ["POS_CHECKOUT"],
    configuration: { paperWidth: "80mm", autoCut: true },
    state: "OPERATIONAL",
    isDefault: true,
  });

  await check("Registers device and retains stable identifier and configuration", () => {
    const fetched = hardwareCapabilityRegistry.getDevice("PRINTER_NAIROBI_COUNTER_1");
    assert.ok(fetched);
    assert.equal(fetched.name, "Epson TM-T20III Thermal Receipt");
    assert.equal(fetched.state, "OPERATIONAL");
    assert.equal(fetched.isDefault, true);
  });

  const scale1 = hardwareCapabilityRegistry.registerDevice({
    id: "SCALE_NAIROBI_DELI_1",
    companyId: TENANT_A,
    storeId: STORE_A1,
    stationId: STATION_01,
    name: "Brecknell 6710U Digital Counter Scale",
    category: "SCALE",
    connectionType: "SERIAL",
    address: "COM3",
    baudRate: 9600,
    supportedPlatforms: ["DESKTOP", "WEB"],
    capabilities: ["SCALE_WEIGH", "SCALE_TARE"],
    authorizedModules: ["POS_CHECKOUT", "INVENTORY_MANAGEMENT"],
    configuration: { protocol: "NCI", unit: "kg" },
    state: "OPERATIONAL",
    isDefault: true,
  });

  await check("Registers weighing scale with serial communication configuration", () => {
    const fetchedScale = hardwareCapabilityRegistry.getDevice("SCALE_NAIROBI_DELI_1");
    assert.ok(fetchedScale);
    assert.equal(fetchedScale.baudRate, 9600);
    assert.equal(fetchedScale.configuration.protocol, "NCI");
  });

  // -----------------------------------------------------------------------------
  // 3. TENANT & STORE ISOLATION
  // -----------------------------------------------------------------------------
  console.log("\n▶ 3. Tenant & Store Boundary Isolation");

  await check("Prevents cross-tenant device visibility and capability discovery", () => {
    const tenantBDevices = hardwareCapabilityRegistry.listDevices(TENANT_B);
    assert.equal(tenantBDevices.length, 0, "Tenant B must not see Tenant A hardware");

    const tenantADevices = hardwareCapabilityRegistry.listDevices(TENANT_A);
    assert.equal(tenantADevices.length, 2, "Tenant A should see registered printer and scale");
  });

  await check("Partitions devices by store location within the same tenant", () => {
    const store1Devices = hardwareCapabilityRegistry.listDevices(TENANT_A, { storeId: STORE_A1 });
    const store2Devices = hardwareCapabilityRegistry.listDevices(TENANT_A, { storeId: STORE_A2 });

    assert.equal(store1Devices.length, 2);
    assert.equal(store2Devices.length, 0);
  });

  // -----------------------------------------------------------------------------
  // 4. STATION-LEVEL CAPABILITY RESOLUTION
  // -----------------------------------------------------------------------------
  console.log("\n▶ 4. Station-Level Capability Resolution");

  await check("Resolves exact station hardware for checkout cashier station", () => {
    const res = hardwareCapabilityRegistry.resolveCapability("PRINT_RECEIPT", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      stationId: STATION_01,
      platform: "DESKTOP",
    });

    assert.equal(res.isAvailable, true);
    assert.equal(res.device?.id, "PRINTER_NAIROBI_COUNTER_1");
    assert.equal(res.device?.stationId, STATION_01);
  });

  await check("Falls back to store-level default device when station ID does not match", () => {
    const res = hardwareCapabilityRegistry.resolveCapability("PRINT_RECEIPT", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      stationId: "UNREGISTERED_MOBILE_TABLET",
      platform: "ANDROID",
    });

    assert.equal(res.isAvailable, true);
    assert.equal(res.device?.id, "PRINTER_NAIROBI_COUNTER_1", "Should fall back to default store printer");
  });

  // -----------------------------------------------------------------------------
  // 5. CROSS-PLATFORM COMPATIBILITY FILTERING
  // -----------------------------------------------------------------------------
  console.log("\n▶ 5. Cross-Platform Compatibility Filtering");

  await check("Enforces platform support when resolving device capabilities", () => {
    // Printer1 supports DESKTOP and ANDROID, but not pure WEB (without spooler dialog)
    const androidRes = hardwareCapabilityRegistry.resolveCapability("PRINT_RECEIPT", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      platform: "ANDROID",
    });
    assert.equal(androidRes.isAvailable, true);
    assert.equal(androidRes.device?.id, "PRINTER_NAIROBI_COUNTER_1");

    // Scale1 supports DESKTOP and WEB, but not ANDROID
    const androidScaleRes = hardwareCapabilityRegistry.resolveCapability("SCALE_WEIGH", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      platform: "ANDROID",
    });
    assert.equal(androidScaleRes.isAvailable, false, "Scale not supported on Android without adapter");
  });

  // -----------------------------------------------------------------------------
  // 6. OPERATIONAL STATE TRANSITIONS & FAULT RECOVERY
  // -----------------------------------------------------------------------------
  console.log("\n▶ 6. Operational State Transitions & Fault Recovery");

  await check("Tracks hardware error states and reflects unreadiness", () => {
    hardwareCapabilityRegistry.updateDeviceState(
      "PRINTER_NAIROBI_COUNTER_1",
      "ERROR_STATE",
      "Thermal head overheat / Paper cover open"
    );

    const printer = hardwareCapabilityRegistry.getDevice("PRINTER_NAIROBI_COUNTER_1");
    assert.equal(printer?.state, "ERROR_STATE");
    assert.equal(printer?.errorMessage, "Thermal head overheat / Paper cover open");

    const res = hardwareCapabilityRegistry.resolveCapability("PRINT_RECEIPT", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      platform: "DESKTOP",
    });
    assert.equal(res.isAvailable, false, "Device in ERROR_STATE must not report as available");
  });

  await check("Recovers device to OPERATIONAL and clears error message on reconnection", () => {
    hardwareCapabilityRegistry.updateDeviceState(
      "PRINTER_NAIROBI_COUNTER_1",
      "OPERATIONAL"
    );

    const printer = hardwareCapabilityRegistry.getDevice("PRINTER_NAIROBI_COUNTER_1");
    assert.equal(printer?.state, "OPERATIONAL");
    assert.equal(printer?.errorMessage, null);

    const res = hardwareCapabilityRegistry.resolveCapability("PRINT_RECEIPT", {
      companyId: TENANT_A,
      storeId: STORE_A1,
      platform: "DESKTOP",
    });
    assert.equal(res.isAvailable, true);
  });

  // -----------------------------------------------------------------------------
  // 7. EVENT BUS NOTIFICATIONS
  // -----------------------------------------------------------------------------
  console.log("\n▶ 7. Real-time Event Subscription Bus");

  await check("Fires notification events to subscribers on state change and registration", () => {
    let receivedEvent: string | null = null;
    let receivedDeviceId: string | null = null;

    const unsubscribe = hardwareCapabilityRegistry.subscribe((event, device) => {
      receivedEvent = event;
      receivedDeviceId = device?.id || null;
    });

    hardwareCapabilityRegistry.updateDeviceState(
      "SCALE_NAIROBI_DELI_1",
      "TEMPORARILY_DISCONNECTED",
      "USB cable unplugged"
    );

    assert.equal(receivedEvent, "DEVICE_STATE_CHANGED");
    assert.equal(receivedDeviceId, "SCALE_NAIROBI_DELI_1");

    unsubscribe();
  });

  // -----------------------------------------------------------------------------
  // 8. UNREGISTRATION & CLEANUP
  // -----------------------------------------------------------------------------
  console.log("\n▶ 8. Safe Device Unregistration");

  await check("Safely unregisters hardware device and removes from lookup index", () => {
    const removed = hardwareCapabilityRegistry.unregisterDevice("SCALE_NAIROBI_DELI_1");
    assert.equal(removed, true);

    const fetched = hardwareCapabilityRegistry.getDevice("SCALE_NAIROBI_DELI_1");
    assert.equal(fetched, undefined);
  });

  console.log("\n=======================================================");
  console.log("  All 12 Hardware Capability Registry Tests Passed!    ");
  console.log("=======================================================\n");
}

runRegistryTests().catch((e) => {
  console.error("Test execution aborted:", e);
  process.exit(1);
});

