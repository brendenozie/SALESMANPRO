/**
 * Hardware Abstraction Layer (HAL) Core Interface & Registry
 * Enables vendor-independent terminal management and event normalization.
 */

import {
  DeviceProtocol,
  NormalizedAccessEvent,
  DeviceStatusReport,
} from "./types";
import { ZKTecoAdmsAdapter } from "./adapters/zktecoAdmsAdapter";
import { HikvisionIsapiAdapter } from "./adapters/hikvisionIsapiAdapter";

export interface IHardwareAdapter {
  readonly protocol: DeviceProtocol;
  readonly vendorName: string;

  /**
   * Health ping and telemetry diagnostics
   */
  pingDevice(device: any): Promise<{ isAlive: boolean; latencyMs: number }>;

  /**
   * Query device status and capacity
   */
  getDeviceStatus(device: any): Promise<DeviceStatusReport>;

  /**
   * Synchronize an authorized subject and their credentials into the physical device
   */
  syncSubject(
    device: any,
    subject: any,
    credentials: any[],
  ): Promise<{ success: boolean; error?: string }>;

  /**
   * Remove an authorized subject or credential from the device
   */
  revokeSubject(
    device: any,
    hardwareTokenId: string,
  ): Promise<{ success: boolean; error?: string }>;

  /**
   * Remote relay trigger to unlock a door, barrier gate, or turnstile
   */
  triggerRelayUnlock(
    device: any,
    relayChannel?: number,
    durationMs?: number,
  ): Promise<{ success: boolean; error?: string }>;

  /**
   * Parse incoming HTTP/TCP payload or webhook from the terminal into normalized events
   */
  parseIncomingPayload(
    rawBody: any,
    headers: Record<string, string>,
  ): Promise<NormalizedAccessEvent[]>;
}

class HardwareAdapterRegistry {
  private adapters = new Map<DeviceProtocol, IHardwareAdapter>();

  public registerAdapter(adapter: IHardwareAdapter): void {
    this.adapters.set(adapter.protocol, adapter);
  }

  public getAdapter(protocol: DeviceProtocol): IHardwareAdapter | undefined {
    return this.adapters.get(protocol);
  }

  public hasAdapter(protocol: DeviceProtocol): boolean {
    return this.adapters.has(protocol);
  }

  public getAllProtocols(): DeviceProtocol[] {
    return Array.from(this.adapters.keys());
  }
}

export const hardwareAdapterRegistry = new HardwareAdapterRegistry();

// Register default vendor adapters
hardwareAdapterRegistry.registerAdapter(new ZKTecoAdmsAdapter());
hardwareAdapterRegistry.registerAdapter(new HikvisionIsapiAdapter());
