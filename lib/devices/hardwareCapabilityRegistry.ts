/**
 * SalesmanPro Central Hardware Capability Registry
 * 
 * Provides an authoritative, single source of truth for all onboarded hardware
 * devices, their exposed capabilities, tenant/store/station ownership, authorized
 * business modules, and operational health status across Web, Desktop (WPF), and Android.
 */

import { PlatformType, detectPlatform } from "@/lib/printing/unifiedPrintClient";
import { DeviceCategory, ConnectionType, DeviceCapabilities } from "@/lib/devices/deviceDiscoveryService";

export type HardwareCapability =
  | "PRINT_RECEIPT"          // Thermal receipts (58mm / 80mm)
  | "PRINT_INVOICE"          // A4 formal commercial tax invoices & statements
  | "PRINT_LABEL"            // Barcode & shelf price labels (direct thermal)
  | "PRINT_KITCHEN_ORDER"    // Kitchen & bar preparation chits
  | "SCAN_BARCODE"           // Handheld USB/Bluetooth barcode scanner gun (keyboard wedge)
  | "SCAN_CAMERA"            // Device camera optical barcode & QR code scanning
  | "CASH_DRAWER_KICK"       // Electronic cash drawer kick via ESC/POS or native pulse
  | "SCALE_WEIGH"            // Digital weighing scale continuous weight reading
  | "SCALE_TARE"             // Digital weighing scale tare / zero calibration
  | "CUSTOMER_DISPLAY"       // Customer-Facing Display (CFD) secondary monitor
  | "PAYMENT_TERMINAL"       // Card terminal, PDQ, or M-Pesa STK peripheral
  | "BIOMETRIC_ATTENDANCE"   // Clock-in/out verification via biometric modality
  | "PHYSICAL_ACCESS_CONTROL"// Relay trip for doors, turnstiles, and boom barriers
  | "FACIAL_RECOGNITION"     // Optical dual-lens facial recognition
  | "FINGERPRINT_VERIFY"     // Capacitive or optical fingerprint matching
  | "CARD_RFID_TAP"          // 13.56 MHz / 125 kHz contactless card reader
  | "RELAY_DOOR_TRIGGER";    // Electronic lock release output pulse

export type DeviceOperationalState =
  | "NOT_DISCOVERED"
  | "DISCOVERED"
  | "COMPATIBILITY_PENDING"
  | "AWAITING_PERMISSIONS"
  | "CONFIGURATION_REQUIRED"
  | "CONNECTED"
  | "TESTING"
  | "OPERATIONAL"
  | "TEMPORARILY_DISCONNECTED"
  | "ERROR_STATE"
  | "DISABLED"
  | "UNREGISTERED";

export type BusinessModule =
  | "POS_CHECKOUT"
  | "POS_RESTAURANT_KDS"
  | "INVENTORY_MANAGEMENT"
  | "INVENTORY_STOCK_AUDIT"
  | "INVENTORY_STOCK_TRANSFER"
  | "INVENTORY_LABEL_STUDIO"
  | "BILLING_INVOICES"
  | "CUSTOMER_FACING_DISPLAY"
  | "PAYMENTS_GATEWAY"
  | "ACCESS_CONTROL"
  | "EMPLOYEE_ATTENDANCE"
  | "STUDENT_ATTENDANCE"
  | "VISITOR_MANAGEMENT"
  | "COMPOUND_GATE";

export interface RegisteredHardwareDevice {
  id: string; // Unique stable device ID (e.g., "PRINTER_STORE1_COUNTER", "SCALE_COM3")
  companyId: string;
  storeId?: string | null;
  stationId?: string | null; // e.g. "POS-01", "DESKTOP-TERMINAL-01"
  name: string;
  category: DeviceCategory;
  connectionType: ConnectionType;
  address: string;
  port?: number | null;
  baudRate?: number | null;
  supportedPlatforms: PlatformType[];
  capabilities: HardwareCapability[];
  authorizedModules: BusinessModule[];
  configuration: Record<string, any>;
  state: DeviceOperationalState;
  isDefault?: boolean;
  errorMessage?: string | null;
  lastHeartbeat: string;
  registeredAt: string;
}

export interface CapabilityResolutionContext {
  companyId: string;
  storeId?: string | null;
  stationId?: string | null;
  platform?: PlatformType;
  preferredActionKey?: string;
}

export interface CapabilityResolutionResult {
  isAvailable: boolean;
  device?: RegisteredHardwareDevice;
  capability: HardwareCapability;
  platform: PlatformType;
  reason?: string;
}

export type RegistryEventListener = (
  event: "DEVICE_REGISTERED" | "DEVICE_UNREGISTERED" | "DEVICE_STATE_CHANGED" | "REGISTRY_RESET",
  device?: RegisteredHardwareDevice
) => void;

/**
 * Standard capability mapping based on device category & heuristics
 */
export function inferCapabilitiesForDevice(
  category: DeviceCategory,
  specs?: DeviceCapabilities
): HardwareCapability[] {
  const caps: HardwareCapability[] = [];

  switch (category) {
    case "PRINTER":
      if (specs?.paperWidth === "A4") {
        caps.push("PRINT_INVOICE");
      } else {
        caps.push("PRINT_RECEIPT");
        caps.push("PRINT_KITCHEN_ORDER");
      }
      if (specs?.barcode || specs?.paperWidth === "58mm") {
        caps.push("PRINT_LABEL");
      }
      if (specs?.openCashDrawer) {
        caps.push("CASH_DRAWER_KICK");
      }
      break;

    case "SCALE":
      caps.push("SCALE_WEIGH");
      caps.push("SCALE_TARE");
      break;

    case "SCANNER":
      caps.push("SCAN_BARCODE");
      break;

    case "CASH_DRAWER":
      caps.push("CASH_DRAWER_KICK");
      break;

    case "DISPLAY":
      caps.push("CUSTOMER_DISPLAY");
      break;

    case "BIOMETRIC_TERMINAL":
      caps.push("BIOMETRIC_ATTENDANCE");
      caps.push("PHYSICAL_ACCESS_CONTROL");
      caps.push("FACIAL_RECOGNITION");
      caps.push("FINGERPRINT_VERIFY");
      caps.push("CARD_RFID_TAP");
      caps.push("RELAY_DOOR_TRIGGER");
      break;

    case "ACCESS_CONTROLLER":
      caps.push("PHYSICAL_ACCESS_CONTROL");
      caps.push("RELAY_DOOR_TRIGGER");
      caps.push("CARD_RFID_TAP");
      break;

    case "RFID_READER":
      caps.push("CARD_RFID_TAP");
      break;
  }

  return caps;
}

/**
 * Authorized modules inferred from capabilities
 */
export function inferAuthorizedModules(capabilities: HardwareCapability[]): BusinessModule[] {
  const modules = new Set<BusinessModule>();

  for (const cap of capabilities) {
    switch (cap) {
      case "PRINT_RECEIPT":
        modules.add("POS_CHECKOUT");
        break;
      case "PRINT_INVOICE":
        modules.add("BILLING_INVOICES");
        modules.add("POS_CHECKOUT");
        break;
      case "PRINT_LABEL":
        modules.add("INVENTORY_LABEL_STUDIO");
        modules.add("INVENTORY_MANAGEMENT");
        break;
      case "PRINT_KITCHEN_ORDER":
        modules.add("POS_RESTAURANT_KDS");
        break;
      case "SCAN_BARCODE":
        modules.add("POS_CHECKOUT");
        modules.add("INVENTORY_MANAGEMENT");
        modules.add("INVENTORY_STOCK_AUDIT");
        modules.add("INVENTORY_STOCK_TRANSFER");
        break;
      case "SCAN_CAMERA":
        modules.add("POS_CHECKOUT");
        modules.add("INVENTORY_MANAGEMENT");
        modules.add("INVENTORY_STOCK_AUDIT");
        break;
      case "CASH_DRAWER_KICK":
        modules.add("POS_CHECKOUT");
        break;
      case "SCALE_WEIGH":
      case "SCALE_TARE":
        modules.add("POS_CHECKOUT");
        modules.add("INVENTORY_MANAGEMENT");
        break;
      case "CUSTOMER_DISPLAY":
        modules.add("CUSTOMER_FACING_DISPLAY");
        modules.add("POS_CHECKOUT");
        break;
      case "PAYMENT_TERMINAL":
        modules.add("POS_CHECKOUT");
        modules.add("PAYMENTS_GATEWAY");
        break;
      case "BIOMETRIC_ATTENDANCE":
        modules.add("EMPLOYEE_ATTENDANCE");
        modules.add("STUDENT_ATTENDANCE");
        modules.add("ACCESS_CONTROL");
        break;
      case "PHYSICAL_ACCESS_CONTROL":
      case "RELAY_DOOR_TRIGGER":
        modules.add("ACCESS_CONTROL");
        modules.add("COMPOUND_GATE");
        modules.add("VISITOR_MANAGEMENT");
        break;
      case "FACIAL_RECOGNITION":
      case "FINGERPRINT_VERIFY":
      case "CARD_RFID_TAP":
        modules.add("ACCESS_CONTROL");
        modules.add("EMPLOYEE_ATTENDANCE");
        modules.add("STUDENT_ATTENDANCE");
        modules.add("VISITOR_MANAGEMENT");
        break;
    }
  }

  return Array.from(modules);
}

/**
 * Hardware Capability Registry Engine
 */
export class HardwareCapabilityRegistry {
  private devices: Map<string, RegisteredHardwareDevice> = new Map();
  private listeners: Set<RegistryEventListener> = new Set();
  private isInitialized = false;

  constructor() {
    this.initFromLocalStorage();
  }

  private initFromLocalStorage() {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem("salesmanpro_hardware_registry");
      if (stored) {
        const parsed: RegisteredHardwareDevice[] = JSON.parse(stored);
        parsed.forEach((d) => this.devices.set(d.id, d));
      }
      this.isInitialized = true;
    } catch (e) {
      console.warn("[HardwareCapabilityRegistry] Failed to initialize from storage:", e);
    }
  }

  private persist() {
    if (typeof window === "undefined") return;
    try {
      const arr = Array.from(this.devices.values());
      localStorage.setItem("salesmanpro_hardware_registry", JSON.stringify(arr));
    } catch (e) {
      console.warn("[HardwareCapabilityRegistry] Failed to persist:", e);
    }
  }

  public subscribe(listener: RegistryEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(event: "DEVICE_REGISTERED" | "DEVICE_UNREGISTERED" | "DEVICE_STATE_CHANGED" | "REGISTRY_RESET", device?: RegisteredHardwareDevice) {
    this.listeners.forEach((fn) => {
      try {
        fn(event, device);
      } catch (err) {
        console.error("[HardwareCapabilityRegistry] Listener notification error:", err);
      }
    });
  }

  /**
   * Register or update a hardware device in the registry
   */
  public registerDevice(device: Omit<RegisteredHardwareDevice, "registeredAt" | "lastHeartbeat"> & { registeredAt?: string; lastHeartbeat?: string }): RegisteredHardwareDevice {
    const existing = this.devices.get(device.id);

    const now = new Date().toISOString();
    const finalDevice: RegisteredHardwareDevice = {
      ...device,
      registeredAt: existing?.registeredAt || device.registeredAt || now,
      lastHeartbeat: now,
      capabilities: device.capabilities?.length ? device.capabilities : inferCapabilitiesForDevice(device.category, device.configuration?.specs),
      authorizedModules: device.authorizedModules?.length ? device.authorizedModules : inferAuthorizedModules(device.capabilities || inferCapabilitiesForDevice(device.category, device.configuration?.specs)),
    };

    // If marked default for its category/store, clear previous default
    if (finalDevice.isDefault) {
      for (const [id, d] of this.devices.entries()) {
        if (
          d.companyId === finalDevice.companyId &&
          d.category === finalDevice.category &&
          d.storeId === finalDevice.storeId &&
          id !== finalDevice.id
        ) {
          this.devices.set(id, { ...d, isDefault: false });
        }
      }
    }

    this.devices.set(finalDevice.id, finalDevice);
    this.persist();
    this.notify("DEVICE_REGISTERED", finalDevice);
    return finalDevice;
  }

  /**
   * Safely remove a device from the registry
   */
  public unregisterDevice(deviceId: string): boolean {
    const device = this.devices.get(deviceId);
    if (!device) return false;

    this.devices.delete(deviceId);
    this.persist();
    this.notify("DEVICE_UNREGISTERED", device);
    return true;
  }

  /**
   * Update the operational state of a device (e.g. CONNECTED, OPERATIONAL, ERROR_STATE)
   */
  public updateDeviceState(deviceId: string, state: DeviceOperationalState, errorMessage?: string | null): boolean {
    const device = this.devices.get(deviceId);
    if (!device) return false;

    const updated: RegisteredHardwareDevice = {
      ...device,
      state,
      errorMessage: errorMessage ?? (state === "OPERATIONAL" ? null : device.errorMessage),
      lastHeartbeat: new Date().toISOString(),
    };

    this.devices.set(deviceId, updated);
    this.persist();
    this.notify("DEVICE_STATE_CHANGED", updated);
    return true;
  }

  /**
   * Retrieve a single device by ID
   */
  public getDevice(deviceId: string): RegisteredHardwareDevice | undefined {
    return this.devices.get(deviceId);
  }

  /**
   * List all registered devices for a tenant with optional store and category filtering
   */
  public listDevices(
    companyId: string,
    filter?: {
      storeId?: string | null;
      category?: DeviceCategory;
      state?: DeviceOperationalState;
      capability?: HardwareCapability;
      module?: BusinessModule;
    }
  ): RegisteredHardwareDevice[] {
    const results: RegisteredHardwareDevice[] = [];

    for (const device of this.devices.values()) {
      if (device.companyId !== companyId) continue;

      if (filter?.storeId !== undefined && filter.storeId !== null) {
        if (device.storeId && device.storeId !== filter.storeId) continue;
      }

      if (filter?.category && device.category !== filter.category) continue;
      if (filter?.state && device.state !== filter.state) continue;
      if (filter?.capability && !device.capabilities.includes(filter.capability)) continue;
      if (filter?.module && !device.authorizedModules.includes(filter.module)) continue;

      results.push(device);
    }

    return results;
  }

  /**
   * Resolve an authoritative device for a given capability and context
   * 
   * Priority:
   * 1. Exact station assignment matching capability
   * 2. Store-level default device matching capability
   * 3. Tenant-wide default device matching capability
   * 4. Virtual / Native fallback adapter
   */
  public resolveCapability(
    capability: HardwareCapability,
    context: CapabilityResolutionContext
  ): CapabilityResolutionResult {
    const platform = context.platform || detectPlatform();
    const candidateDevices = this.listDevices(context.companyId, {
      storeId: context.storeId,
      capability,
    });

    // Filter by platform compatibility
    const platformCompatible = candidateDevices.filter(
      (d) => d.supportedPlatforms.includes(platform) && d.state !== "DISABLED"
    );

    if (platformCompatible.length === 0) {
      // Check if this capability has a native web/browser fallback
      if (capability === "PRINT_RECEIPT" || capability === "PRINT_INVOICE" || capability === "PRINT_LABEL") {
        return {
          isAvailable: true,
          capability,
          platform,
          reason: "Standard system print spooler fallback",
        };
      }
      if (capability === "SCAN_CAMERA") {
        return {
          isAvailable: typeof navigator !== "undefined" && !!navigator.mediaDevices,
          capability,
          platform,
          reason: "Native WebRTC camera fallback",
        };
      }
      if (capability === "CUSTOMER_DISPLAY") {
        return {
          isAvailable: typeof BroadcastChannel !== "undefined",
          capability,
          platform,
          reason: "BroadcastChannel CFD fallback",
        };
      }

      return {
        isAvailable: false,
        capability,
        platform,
        reason: `No registered device exposing capability '${capability}' for store ${context.storeId || "default"} on platform ${platform}`,
      };
    }

    // 1. Station match
    if (context.stationId) {
      const stationMatch = platformCompatible.find((d) => d.stationId === context.stationId);
      if (stationMatch) {
        return {
          isAvailable: stationMatch.state === "OPERATIONAL" || stationMatch.state === "CONNECTED",
          device: stationMatch,
          capability,
          platform,
        };
      }
    }

    // 2. Default device
    const defaultDevice = platformCompatible.find((d) => d.isDefault) || platformCompatible[0];

    return {
      isAvailable: defaultDevice.state === "OPERATIONAL" || defaultDevice.state === "CONNECTED",
      device: defaultDevice,
      capability,
      platform,
    };
  }

  /**
   * Discover all capabilities available to a specific business module
   */
  public getCapabilitiesForModule(
    moduleId: BusinessModule,
    context: CapabilityResolutionContext
  ): Record<HardwareCapability, CapabilityResolutionResult> {
    const capabilityKeys: HardwareCapability[] = [
      "PRINT_RECEIPT",
      "PRINT_INVOICE",
      "PRINT_LABEL",
      "PRINT_KITCHEN_ORDER",
      "SCAN_BARCODE",
      "SCAN_CAMERA",
      "CASH_DRAWER_KICK",
      "SCALE_WEIGH",
      "SCALE_TARE",
      "CUSTOMER_DISPLAY",
      "PAYMENT_TERMINAL",
    ];

    const results = {} as Record<HardwareCapability, CapabilityResolutionResult>;

    for (const cap of capabilityKeys) {
      const res = this.resolveCapability(cap, context);
      if (res.isAvailable) {
        results[cap] = res;
      }
    }

    return results;
  }

  /**
   * Clear registry (used in test isolation)
   */
  public reset() {
    this.devices.clear();
    this.persist();
    this.notify("REGISTRY_RESET");
  }
}

export const hardwareCapabilityRegistry = new HardwareCapabilityRegistry();

