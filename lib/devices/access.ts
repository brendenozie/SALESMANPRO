import type { PermissionId } from "@/lib/rbac/permissions";

/** Printers and register hardware: anyone who prints may read them, registers and settings may change them. */
export const DEVICE_READERS: PermissionId[] = [
  "pos.access", "pos.print", "settings.store", "settings.company",
  "orders.view", "products.view", "inventory.view", "restaurant.view", "restaurant.manage", "services.view", "logistics.view",
];
export const DEVICE_EDITORS: PermissionId[] = ["settings.store", "settings.company", "pos.access"];

/** Printer (LPR, IPP, raw) and biometric terminal ports. */
const DEVICE_PORTS = new Set([515, 631, 4370, 8000, 9100, 9101, 9102, 9103, 37777]);

const PRIVATE_IPV4 = /^(10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/;

/** Devices sit on the store's own network. Names, public and loopback addresses are never contacted. */
export function isDeviceAddress(host: unknown, port: number): host is string {
  const address = String(host ?? "").trim();
  return PRIVATE_IPV4.test(address) && address.split(".").every((n) => Number(n) <= 255) && DEVICE_PORTS.has(port);
}

/** "192.168.1" from "192.168.1.", "192.168.1.7" or nothing. Null when it is not a private range. */
export function deviceSubnet(subnet: unknown): string | null {
  const parts = String(subnet || "192.168.1").trim().split(".").filter(Boolean).slice(0, 3);
  const base = parts.join(".");
  return parts.length === 3 && isDeviceAddress(`${base}.1`, 9100) ? base : null;
}
