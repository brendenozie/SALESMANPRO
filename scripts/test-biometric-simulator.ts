/**
 * Biometric Hardware Terminal Simulator & End-to-End Test Suite
 * Simulates real-time physical punches from ZKTeco ADMS and Hikvision MinMoe terminals,
 * exercises policy evaluation, attendance projection, and dynamic QR verification.
 * 
 * Usage:
 *   npx ts-node scripts/test-biometric-simulator.ts
 */

const API_BASE = process.env.SALESMANPRO_API_URL || "http://localhost:3000";

interface SimulationConfig {
  serialNumber: string;
  hardwareTokenId: string;
  modality: "FINGERPRINT" | "FACE" | "RFID";
  direction: "ENTRY" | "EXIT";
}

async function simulateZKTecoPunch(config: SimulationConfig) {
  console.log(`\n[ZKTeco ADMS Simulator] Emitting punch for SN: ${config.serialNumber}...`);
  const now = new Date();
  const dateStr = now.toISOString().replace("T", " ").substring(0, 19);
  
  // ZKTeco verify types: 1=Fingerprint, 15=Face, 4=Card
  const verifyType = config.modality === "FACE" ? "15" : config.modality === "RFID" ? "4" : "1";
  const state = config.direction === "ENTRY" ? "0" : "1";

  // Tab-delimited payload
  const body = `${config.hardwareTokenId}\t${dateStr}\t${verifyType}\t${state}\t0\n`;
  const url = `${API_BASE}/api/access/adms?SN=${encodeURIComponent(config.serialNumber)}&table=ATTLOG`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body,
    });
    const text = await res.text();
    console.log(`[ZKTeco ADMS Simulator] Status: ${res.status} | Response: ${text.trim()}`);
    return { success: res.status === 200, response: text.trim() };
  } catch (err: any) {
    console.error(`[ZKTeco ADMS Simulator] Network Error:`, err.message);
    return { success: false, error: err.message };
  }
}

async function simulateHikvisionIsapi(config: SimulationConfig) {
  console.log(`\n[Hikvision ISAPI Simulator] Emitting alert event for SN: ${config.serialNumber}...`);
  const subEventType = config.modality === "FACE" ? 75 : config.modality === "RFID" ? 76 : 77;
  const direction = config.direction === "ENTRY" ? 1 : 2;

  const payload = {
    AccessControllerEvent: {
      deviceSerialNo: config.serialNumber,
      employeeNoString: config.hardwareTokenId,
      time: new Date().toISOString(),
      subEventType,
      direction,
      majorEventType: 5,
    },
  };

  try {
    const res = await fetch(`${API_BASE}/api/access/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-device-sn": config.serialNumber,
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    console.log(`[Hikvision ISAPI Simulator] Status: ${res.status} | Response:`, JSON.stringify(json));
    return { success: res.status === 200, response: json };
  } catch (err: any) {
    console.error(`[Hikvision ISAPI Simulator] Network Error:`, err.message);
    return { success: false, error: err.message };
  }
}

async function simulateVisitorWorkflow() {
  console.log(`\n[Visitor Pass Simulator] Testing dynamic QR pass lifecycle...`);
  try {
    // 1. Issue Pass
    const issueRes = await fetch(`${API_BASE}/api/access/visitors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId: "SIMULATED_COMPANY",
        hostSubjectId: "SIMULATED_HOST",
        visitorName: "Test Visitor John",
        visitorPhone: "+254712345678",
        purpose: "Contractor Inspection",
        validTo: new Date(Date.now() + 3600000).toISOString(),
      }),
    });
    const issueData = await issueRes.json();
    console.log(`[Visitor Pass Simulator] Pass Created:`, issueData.success);

    if (issueData.data?.dynamicQrToken) {
      const token = issueData.data.dynamicQrToken;
      console.log(`[Visitor Pass Simulator] Testing Token Verification at Gate...`);
      
      const verifyRes = await fetch(`${API_BASE}/api/access/visitors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VERIFY_TOKEN",
          token,
        }),
      });
      const verifyData = await verifyRes.json();
      console.log(`[Visitor Pass Simulator] Verification Result:`, verifyData);
    }
  } catch (err: any) {
    console.error(`[Visitor Pass Simulator] Error:`, err.message);
  }
}

async function runAllSimulations() {
  console.log("============================================================");
  console.log("🚀 STARTING SALESMANPRO BIOMETRIC HARDWARE SIMULATION SUITE");
  console.log("============================================================");

  // 1. ZKTeco Face Punch
  await simulateZKTecoPunch({
    serialNumber: "ZK-SPEEDFACE-TEST-01",
    hardwareTokenId: "101",
    modality: "FACE",
    direction: "ENTRY",
  });

  // 2. ZKTeco Fingerprint Exit
  await simulateZKTecoPunch({
    serialNumber: "ZK-MB20-TEST-02",
    hardwareTokenId: "102",
    modality: "FINGERPRINT",
    direction: "EXIT",
  });

  // 3. Hikvision MinMoe Facial Event
  await simulateHikvisionIsapi({
    serialNumber: "HIK-MINMOE-TEST-03",
    hardwareTokenId: "105",
    modality: "FACE",
    direction: "ENTRY",
  });

  // 4. Visitor Workflow
  await simulateVisitorWorkflow();

  console.log("\n============================================================");
  console.log("✅ SIMULATION SUITE COMPLETE");
  console.log("============================================================");
}

// Auto-run if executed directly
runAllSimulations().catch(console.error);

