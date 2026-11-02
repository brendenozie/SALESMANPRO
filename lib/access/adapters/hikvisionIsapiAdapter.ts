/**
 * Hikvision ISAPI / ISUP Hardware Adapter
 * Handles event stream parsing and remote door relay triggers for Hikvision MinMoe series.
 */

import { IHardwareAdapter } from "../hardwareAdapter";
import {
  DeviceProtocol,
  NormalizedAccessEvent,
  DeviceStatusReport,
  DirectionType,
  CredentialType,
} from "../types";

export class HikvisionIsapiAdapter implements IHardwareAdapter {
  public readonly protocol: DeviceProtocol = "HIKVISION_ISAPI";
  public readonly vendorName = "Hikvision";

  public async pingDevice(device: any): Promise<{ isAlive: boolean; latencyMs: number }> {
    if (!device.lastHeartbeatAt) {
      return { isAlive: false, latencyMs: 0 };
    }
    const diffMs = Date.now() - new Date(device.lastHeartbeatAt).getTime();
    return {
      isAlive: diffMs < 120000,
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
    // Queued via DeviceSyncJob to invoke PUT /ISAPI/AccessControl/UserInfo/Record
    return { success: true };
  }

  public async revokeSubject(
    device: any,
    hardwareTokenId: string,
  ): Promise<{ success: boolean; error?: string }> {
    // Queued via DeviceSyncJob to invoke PUT /ISAPI/AccessControl/UserInfo/Delete
    return { success: true };
  }

  public async triggerRelayUnlock(
    device: any,
    relayChannel: number = 1,
    durationMs: number = 5000,
  ): Promise<{ success: boolean; error?: string }> {
    // In ISAPI: PUT /ISAPI/AccessControl/RemoteControl/door/<relayChannel> with <cmd>open</cmd>
    return { success: true };
  }

  /**
   * Parses Hikvision ISAPI / ISUP JSON alert event webhook
   */
  public async parseIncomingPayload(
    rawBody: any,
    headers: Record<string, string>,
  ): Promise<NormalizedAccessEvent[]> {
    const events: NormalizedAccessEvent[] = [];
    const payload = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;

    const accessEvent = payload?.AccessControllerEvent || payload;
    if (!accessEvent) return events;

    const serialNumber =
      headers["x-device-sn"] ||
      payload?.serialNo ||
      accessEvent?.deviceSerialNo ||
      "";

    const employeeNo = accessEvent?.employeeNoString || accessEvent?.employeeNo;
    const cardNo = accessEvent?.cardNo;
    const timeStr = accessEvent?.time || payload?.dateTime;
    const date = timeStr ? new Date(timeStr) : new Date();

    const subEventType = accessEvent?.subEventType || 0;
    // Common Hikvision subEventTypes: 75=Face verified, 76=Card verified, 77=Fingerprint verified
    let authMethod: CredentialType = "FACE_TEMPLATE_REF";
    if (subEventType === 76 || cardNo) {
      authMethod = "RFID_MIFARE_UID";
    } else if (subEventType === 77) {
      authMethod = "FINGERPRINT_TEMPLATE_REF";
    }

    // Direction: 1=Entry, 2=Exit
    const directionRaw = accessEvent?.direction;
    let direction: DirectionType = "UNKNOWN";
    if (directionRaw === 1 || directionRaw === "in") direction = "ENTRY";
    else if (directionRaw === 2 || directionRaw === "out") direction = "EXIT";

    events.push({
      companyId: "",
      serialNumber,
      hardwareTokenId: employeeNo ? String(employeeNo) : undefined,
      cardUid: cardNo ? String(cardNo) : undefined,
      timestamp: isNaN(date.getTime()) ? new Date() : date,
      direction,
      authMethod,
      rawIdentifier: cardNo || employeeNo || "UNKNOWN",
      isOfflineEvent: false,
    });

    return events;
  }
}

