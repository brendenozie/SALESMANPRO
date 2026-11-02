/**
 * ZKTeco ADMS (Automatic Data Master Server) Hardware Adapter
 * Implements HTTP PUSH protocol (/iclock/cdata) used by ZKTeco SpeedFace, MB20, SilkBio, etc.
 */

import { IHardwareAdapter } from "../hardwareAdapter";
import {
  DeviceProtocol,
  NormalizedAccessEvent,
  DeviceStatusReport,
  DirectionType,
  CredentialType,
} from "../types";

export class ZKTecoAdmsAdapter implements IHardwareAdapter {
  public readonly protocol: DeviceProtocol = "ZKTECO_ADMS_HTTP";
  public readonly vendorName = "ZKTeco";

  public async pingDevice(device: any): Promise<{ isAlive: boolean; latencyMs: number }> {
    if (!device.lastHeartbeatAt) {
      return { isAlive: false, latencyMs: 0 };
    }
    const diffMs = Date.now() - new Date(device.lastHeartbeatAt).getTime();
    return {
      isAlive: diffMs < 120000, // Alive if heartbeat within last 2 minutes
      latencyMs: diffMs,
    };
  }

  public async getDeviceStatus(device: any): Promise<DeviceStatusReport> {
    const isAlive = (await this.pingDevice(device)).isAlive;
    return {
      isOnline: isAlive,
      lastHeartbeat: device.lastHeartbeatAt ? new Date(device.lastHeartbeatAt) : new Date(0),
      ipAddress: device.ipAddress || undefined,
      firmwareVersion: device.firmwareVersion || undefined,
    };
  }

  public async syncSubject(
    device: any,
    subject: any,
    credentials: any[],
  ): Promise<{ success: boolean; error?: string }> {
    // In ADMS, commands are queued in DeviceSyncJob and served when the device polls /iclock/getrequest
    return { success: true };
  }

  public async revokeSubject(
    device: any,
    hardwareTokenId: string,
  ): Promise<{ success: boolean; error?: string }> {
    // Queued command: DATA DELETE user pin={hardwareTokenId}
    return { success: true };
  }

  public async triggerRelayUnlock(
    device: any,
    relayChannel: number = 1,
    durationMs: number = 5000,
  ): Promise<{ success: boolean; error?: string }> {
    // Queued command: CONTROL DEVICE 01010101 (door unlock)
    return { success: true };
  }

  /**
   * Parses ZKTeco ADMS POST payload from /iclock/cdata
   * Formats:
   * 1. Tab-delimited ATTLOG lines:
   *    `<UserPin>\t<YYYY-MM-DD HH:MM:SS>\t<VerifyType>\t<VerifyState>\t<WorkCode>`
   * 2. Key-value string or JSON
   */
  public async parseIncomingPayload(
    rawBody: any,
    headers: Record<string, string>,
  ): Promise<NormalizedAccessEvent[]> {
    const events: NormalizedAccessEvent[] = [];
    const textBody = typeof rawBody === "string" ? rawBody : (rawBody?.toString?.() || "");

    const sn = headers["x-device-sn"] || headers["sn"] || "";

    if (!textBody.trim()) {
      return events;
    }

    const lines = textBody.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const tokens = trimmed.split("\t");
      if (tokens.length >= 2) {
        const pin = tokens[0].trim();
        const timestampStr = tokens[1].trim();
        const verifyTypeRaw = tokens[2]?.trim() || "1"; // 1=Fingerprint, 15=Face, 4=Card, 0=Password
        const stateRaw = tokens[3]?.trim() || "0";      // 0=Check-in, 1=Check-out, 4=Overtime in, 5=Overtime out

        const parsedDate = new Date(timestampStr.replace(" ", "T"));
        const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

        let authMethod: CredentialType = "FINGERPRINT_TEMPLATE_REF";
        if (verifyTypeRaw === "15") authMethod = "FACE_TEMPLATE_REF";
        else if (verifyTypeRaw === "4") authMethod = "RFID_MIFARE_UID";
        else if (verifyTypeRaw === "0") authMethod = "PIN_CODE";

        let direction: DirectionType = "UNKNOWN";
        if (stateRaw === "0" || stateRaw === "4") direction = "ENTRY";
        else if (stateRaw === "1" || stateRaw === "5") direction = "EXIT";

        events.push({
          companyId: "", // Resolved by ingestion service using device SN
          serialNumber: sn,
          hardwareTokenId: pin,
          timestamp: validDate,
          direction,
          authMethod,
          rawIdentifier: pin,
          isOfflineEvent: false,
        });
      }
    }

    return events;
  }
}

