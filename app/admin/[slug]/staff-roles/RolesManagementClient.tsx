"use client";

import React, { useState, useMemo } from "react";
import {
  ShieldCheckIcon as ShieldCheck,
  PlusIcon as Plus,
  DocumentDuplicateIcon as Copy,
  TrashIcon as Trash2,
  CheckIcon as Check,
  XMarkIcon as X,
  SparklesIcon as Sparkles,
  ClockIcon as History,
  ArrowsRightLeftIcon as GitCompare,
  PowerIcon as Power,
  EyeIcon as Eye,
  LockClosedIcon as Lock,
} from "@heroicons/react/24/outline";
import {
  PERMISSION_DEFINITIONS,
  PERMISSION_MODULES,
  PermissionId,
} from "@/lib/rbac/permissions";
import { ROLE_TEMPLATES } from "@/lib/rbac/roleTemplates";

interface RoleRecord {
  id: string;
  name: string;
  description?: string;
  vertical?: string;
  isActive: boolean;
  permissions: PermissionId[];
  staffCount: number;
  createdAt: string;
  updatedAt: string;
}

interface AuditLogRecord {
  id: string;
  action: string;
  summary?: string;
  actorName?: string;
  actorEmail?: string;
  createdAt: string;
}

interface Props {
  initialRoles?: RoleRecord[];
  initialAuditLogs?: AuditLogRecord[];
  companyId: string;
  slug: string;
}

export default function RolesManagementClient({
  initialRoles = [],
  initialAuditLogs = [],
  companyId,
}: Props) {
  const [roles, setRoles] = useState<RoleRecord[]>(initialRoles);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>(initialAuditLogs);
  const [activeTab, setActiveTab] = useState<"roles" | "templates" | "compare" | "audit">("roles");

  // Editor state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Set<PermissionId>>(new Set(["dashboard.view"]));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Comparison state
  const [compareA, setCompareA] = useState<string>(initialRoles[0]?.id || "");
  const [compareB, setCompareB] = useState<string>(initialRoles[1]?.id || "");

  const [verticalFilter, setVerticalFilter] = useState<string>("all");

  const openNewRole = (prefill?: { name: string; description: string; permissions: PermissionId[] }) => {
    setEditingRoleId(null);
    setRoleName(prefill?.name || "");
    setRoleDesc(prefill?.description || "");
    setSelectedPerms(new Set(prefill?.permissions || ["dashboard.view"]));
    setErrorMsg(null);
    setIsEditorOpen(true);
  };

  const openEditRole = (role: RoleRecord) => {
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleDesc(role.description || "");
    setSelectedPerms(new Set(role.permissions || []));
    setErrorMsg(null);
    setIsEditorOpen(true);
  };

  const togglePerm = (permId: PermissionId) => {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(permId)) next.delete(permId);
      else next.add(permId);
      return next;
    });
  };

  const toggleModuleAll = (moduleId: string) => {
    const defs = PERMISSION_DEFINITIONS.filter((d) => d.module === moduleId).map((d) => d.id);
    const allSelected = defs.every((id) => selectedPerms.has(id));
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      for (const id of defs) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const refreshAudit = async () => {
    try {
      const res = await fetch(`/api/admin/rbac/audit?companyId=${companyId}&limit=30`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) setAuditLogs(json.data);
    } catch { }
  };

  const handleSaveRole = async () => {
    if (!roleName.trim()) {
      setErrorMsg("Role name is required.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        companyId,
        name: roleName.trim(),
        description: roleDesc.trim(),
        permissions: Array.from(selectedPerms),
      };

      const url = editingRoleId ? `/api/admin/roles/${editingRoleId}?companyId=${companyId}` : `/api/admin/roles?companyId=${companyId}`;
      const method = editingRoleId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || json.error || "Failed to save role");
        return;
      }

      const saved = json.data;
      if (editingRoleId) {
        setRoles((prev) =>
          prev.map((r) => (r.id === editingRoleId ? { ...r, ...saved, permissions: saved.permissions || [] } : r)),
        );
      } else {
        setRoles((prev) => [{ ...saved, staffCount: 0, isActive: true, permissions: saved.permissions || [] }, ...prev]);
      }
      setIsEditorOpen(false);
      await refreshAudit();
    } catch {
      setErrorMsg("Network error while saving role.");
    } finally {
      setSaving(false);
    }
  };

  const handleCloneRole = async (role: RoleRecord) => {
    const newName = `${role.name} (Copy)`;
    try {
      const res = await fetch(`/api/admin/roles?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: newName,
          description: role.description,
          cloneFromRoleId: role.id,
          permissions: role.permissions,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setRoles((prev) => [{ ...json.data, staffCount: 0, isActive: true }, ...prev]);
        await refreshAudit();
      } else {
        alert(json.message || "Failed to clone role");
      }
    } catch { }
  };

  const handleToggleActive = async (role: RoleRecord) => {
    try {
      const res = await fetch(`/api/admin/roles/${role.id}?companyId=${companyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !role.isActive }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setRoles((prev) => prev.map((r) => (r.id === role.id ? { ...r, isActive: !role.isActive } : r)));
        await refreshAudit();
      }
    } catch { }
  };

  const handleDeleteRole = async (role: RoleRecord) => {
    if (!confirm(`Delete role "${role.name}"? Assigned staff will revert to fallback permissions.`)) return;
    try {
      const res = await fetch(`/api/admin/roles/${role.id}?companyId=${companyId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setRoles((prev) => prev.filter((r) => r.id !== role.id));
        await refreshAudit();
      }
    } catch { }
  };

  const verticals = useMemo(() => {
    const set = new Set(ROLE_TEMPLATES.map((t) => t.vertical));
    return ["all", ...Array.from(set)];
  }, []);

  const filteredTemplates = useMemo(
    () => (verticalFilter === "all" ? ROLE_TEMPLATES : ROLE_TEMPLATES.filter((t) => t.vertical === verticalFilter)),
    [verticalFilter],
  );

  const previewSummary = useMemo(() => {
    const can: string[] = [];
    const cannot: string[] = [];
    for (const mod of PERMISSION_MODULES) {
      const defs = PERMISSION_DEFINITIONS.filter((d) => d.module === mod.id);
      const granted = defs.filter((d) => selectedPerms.has(d.id));
      if (granted.length === 0) cannot.push(mod.label);
      else if (granted.length === defs.length) can.push(`${mod.label} (Full)`);
      else can.push(`${mod.label} (${granted.length}/${defs.length})`);
    }
    return { can, cannot };
  }, [selectedPerms]);

  const roleAObj = roles.find((r) => r.id === compareA);
  const roleBObj = roles.find((r) => r.id === compareB);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            Roles & Granular Permissions
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Define custom roles, instantiate vertical templates, compare permissions, and audit every RBAC change.
          </p>
        </div>
        <button
          onClick={() => openNewRole()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Create Custom Role
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: "roles", label: `Company Roles (${roles.length})`, icon: ShieldCheck },
          { id: "templates", label: `Role Templates (${ROLE_TEMPLATES.length})`, icon: Sparkles },
          { id: "compare", label: "Compare Roles", icon: GitCompare },
          { id: "audit", label: `Audit History (${auditLogs.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${active
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Company Roles */}
      {activeTab === "roles" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center bg-white dark:bg-slate-900">
              <ShieldCheck className="w-10 h-10 mx-auto text-slate-400 mb-3" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">No Custom Roles Yet</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Start from one of the 22 vertical role templates or create a custom role.
              </p>
              <button
                onClick={() => setActiveTab("templates")}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
              >
                <Sparkles className="w-4 h-4" />
                Browse Role Templates
              </button>
            </div>
          ) : (
            roles.map((role) => (
              <div
                key={role.id}
                className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 shadow-sm flex flex-col justify-between ${role.isActive
                    ? "border-slate-200 dark:border-slate-800"
                    : "border-amber-300/60 dark:border-amber-800/60 opacity-75"
                  }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{role.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {role.description || "Custom role permission set"}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${role.isActive
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                    >
                      {role.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {role.permissions.length} permissions
                    </span>
                    <span>•</span>
                    <span>{role.staffCount} staff assigned</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {role.permissions.slice(0, 6).map((p) => (
                      <span
                        key={p}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono"
                      >
                        {p}
                      </span>
                    ))}
                    {role.permissions.length > 6 && (
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold">
                        +{role.permissions.length - 6} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => openEditRole(role)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Edit Permissions
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleCloneRole(role)}
                      title="Duplicate role"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(role)}
                      title={role.isActive ? "Deactivate role" : "Reactivate role"}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteRole(role)}
                      title="Delete role"
                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: Default Role Templates */}
      {activeTab === "templates" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {verticals.map((v) => (
              <button
                key={v}
                onClick={() => setVerticalFilter(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${verticalFilter === v
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.key}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{tpl.name}</h3>
                    <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {tpl.vertical}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{tpl.description}</p>
                  <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-3">
                    {tpl.permissions.length} permissions • Default scope: {tpl.defaultScope}
                  </p>
                </div>
                <button
                  onClick={() =>
                    openNewRole({
                      name: tpl.name,
                      description: tpl.description,
                      permissions: tpl.permissions,
                    })
                  }
                  className="mt-4 w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white text-xs font-semibold transition-colors"
                >
                  Use & Customize Template
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Permission Comparison */}
      {activeTab === "compare" && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Role A</label>
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Select Role A</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Role B</label>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Select Role B</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {roleAObj && roleBObj ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-4">Permission</th>
                    <th className="py-2 px-4">{roleAObj.name}</th>
                    <th className="py-2 px-4">{roleBObj.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {PERMISSION_DEFINITIONS.map((def) => {
                    const hasA = roleAObj.permissions.includes(def.id);
                    const hasB = roleBObj.permissions.includes(def.id);
                    if (!hasA && !hasB) return null;
                    return (
                      <tr key={def.id} className={hasA !== hasB ? "bg-amber-50/50 dark:bg-amber-950/20" : ""}>
                        <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-200">
                          {def.label} <span className="text-slate-400 font-mono">({def.id})</span>
                        </td>
                        <td className="py-2 px-4">
                          {hasA ? <Check className="w-4 h-4 text-emerald-600" /> : <X className="w-4 h-4 text-slate-300" />}
                        </td>
                        <td className="py-2 px-4">
                          {hasB ? <Check className="w-4 h-4 text-emerald-600" /> : <X className="w-4 h-4 text-slate-300" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select two roles above to compare their permissions side by side.</p>
          )}
        </div>
      )}

      {/* TAB 4: Audit History */}
      {activeTab === "audit" && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No role or permission changes recorded yet.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="inline-block text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 mr-2">
                    {log.action}
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-white">{log.summary}</span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    By {log.actorName || log.actorEmail || "Administrator"}
                  </p>
                </div>
                <span className="text-xs text-slate-400 shrink-0">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Role Editor Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingRoleId ? "Edit Role Permissions" : "Create Custom Role"}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedPerms.size} granular permissions selected
                </p>
              </div>
              <button onClick={() => setIsEditorOpen(false)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
              <div className="lg:col-span-2 space-y-5">
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Role Name *
                    </label>
                    <input
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="e.g. Store Manager"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Description
                    </label>
                    <input
                      value={roleDesc}
                      onChange={(e) => setRoleDesc(e.target.value)}
                      placeholder="Brief summary of responsibilities"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Permission Matrix by Module */}
                <div className="space-y-3">
                  {PERMISSION_MODULES.map((mod) => {
                    const defs = PERMISSION_DEFINITIONS.filter((d) => d.module === mod.id);
                    const allChecked = defs.every((d) => selectedPerms.has(d.id));
                    return (
                      <div
                        key={mod.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">{mod.label}</h4>
                            <p className="text-[11px] text-slate-500">{mod.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleModuleAll(mod.id)}
                            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            {allChecked ? "Clear All" : "Select All"}
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {defs.map((def) => {
                            const checked = selectedPerms.has(def.id);
                            return (
                              <label
                                key={def.id}
                                className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${checked
                                    ? "bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800"
                                    : "border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePerm(def.id)}
                                  className="mt-0.5 rounded border-slate-300 text-blue-600"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                    {def.label}
                                    {def.sensitive && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                        Sensitive
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 truncate">{def.description}</p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Permission Preview Sidebar */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-4 h-fit sticky top-0">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Eye className="w-4 h-4 text-blue-600" />
                  Permission Preview
                </div>
                <div>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase mb-1.5">
                    Can Access ({previewSummary.can.length})
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {previewSummary.can.map((item) => (
                      <li key={item} className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400 uppercase mb-1.5">
                    Cannot Access ({previewSummary.cannot.length})
                  </p>
                  <ul className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {previewSummary.cannot.slice(0, 8).map((item) => (
                      <li key={item} className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        {item}
                      </li>
                    ))}
                    {previewSummary.cannot.length > 8 && (
                      <li className="text-[11px] italic">+{previewSummary.cannot.length - 8} more blocked modules</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-950">
              <button
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRole}
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {saving ? "Saving..." : editingRoleId ? "Update Role" : "Create Role"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
