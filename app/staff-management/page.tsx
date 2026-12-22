
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

type Staff = {
  id: string;
  staff_code?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  role: string;
  is_active: boolean;
  custom_role_id?: string | null;
  created_at?: string;
};

type CustomRole = {
  id: string;
  name: string;
  base_role: string;
  permissions: string[];
  is_active: boolean;
};

const ROLE_OPTIONS = [
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "kitchen", label: "Kitchen Staff" },
  { value: "waiter", label: "Waiter" },
  { value: "admin", label: "Admin" },
];

const PERMISSIONS = [
  ["orders_view", "View Orders"],
  ["orders_manage", "Manage Orders"],
  ["menu_manage", "Manage Menu"],
  ["tables_manage", "Manage Tables"],
  ["offers_manage", "Manage Offers"],
  ["reports_view", "View Reports"],
  ["attendance_view", "View Attendance"],
  ["kitchen_view", "Kitchen View"],
  ["complaints_manage", "Manage Complaints"],
];

async function request(path: string, method = "GET", body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (!token) {
    throw new Error("Session expired. Please login again.");
  }

  const response = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || result.message || "Request failed.");
  }

  return result;
}

function getRows<T>(result: any, keys: string[]): T[] {
  if (Array.isArray(result)) return result;

  for (const key of keys) {
    if (Array.isArray(result?.[key])) return result[key];
  }

  return [];
}

export default function StaffManagement() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("cashier");

  const [selected, setSelected] = useState<Staff | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState("cashier");
  const [newPassword, setNewPassword] = useState("");

  const [customName, setCustomName] = useState("");
  const [customBaseRole, setCustomBaseRole] = useState("waiter");
  const [customPermissions, setCustomPermissions] = useState<string[]>([
    "orders_view",
  ]);

  const loadData = useCallback(async () => {
    setError("");

    try {
      const [staffResult, roleResult] = await Promise.all([
        request("/api/admin/staff"),
        request("/api/admin/custom-roles"),
      ]);

      setStaff(getRows<Staff>(staffResult, ["staff", "profiles", "users"]));
      setRoles(getRows<CustomRole>(roleResult, ["roles", "custom_roles"]));
    } catch (e: any) {
      setError(e.message || "Could not load staff information.");
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const { data } = await supabase.auth.getSession();

        if (!data.session) {
          location.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.session.user.id)
          .single();

        if (profileError || profile?.role !== "owner") {
          if (active) {
            setError("Only the Owner can manage staff.");
            setLoading(false);
          }
          return;
        }

        if (active) {
          setAllowed(true);
          await loadData();
          setLoading(false);
        }
      } catch (e: any) {
        if (active) {
          setError(e.message || "Could not verify Owner access.");
          setLoading(false);
        }
      }
    }

    init();

    return () => {
      active = false;
    };
  }, [loadData]);

  async function runAction(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMsg("");

    try {
      await action();
      setMsg(success);
      await loadData();
    } catch (e: any) {
      setError(e.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function addStaff() {
    if (!name.trim() || !email.trim() || !password) {
      setError("Name, email and password are required.");
      return;
    }

    await runAction(async () => {
      await request("/api/admin/staff", "POST", {
        full_name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
      });

      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      setRole("cashier");
    }, "Staff account created successfully.");
  }

  function openEdit(person: Staff) {
    setSelected(person);
    setEditName(person.full_name || "");
    setEditEmail(person.email || "");
    setEditPhone(person.phone || "");
    setEditRole(person.role || "cashier");
    setNewPassword("");
    setMsg("");
    setError("");
  }

  async function saveStaff() {
    if (!selected) return;

    await runAction(async () => {
      await request(`/api/admin/staff/${selected.id}`, "PATCH", {
        full_name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        role: editRole,
      });

      setSelected(null);
    }, "Staff details updated successfully.");
  }

  async function toggleStaff(person: Staff) {
    const next = !person.is_active;

    if (!window.confirm(
      `${next ? "Activate" : "Deactivate"} ${person.full_name || person.email}?`
    )) return;

    await runAction(async () => {
      await request(`/api/admin/staff/${person.id}`, "PATCH", {
        is_active: next,
      });
    }, next ? "Staff activated." : "Staff deactivated.");
  }

  async function resetPassword() {
    if (!selected || !newPassword) {
      setError("Enter the new password.");
      return;
    }

    await runAction(async () => {
      await request(
        `/api/admin/staff/${selected.id}/reset-password`,
        "POST",
        { password: newPassword }
      );

      setNewPassword("");
    }, "Staff password reset successfully.");
  }

  function togglePermission(permission: string) {
    setCustomPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    );
  }

  async function createCustomRole() {
    if (!customName.trim()) {
      setError("Enter a custom role name.");
      return;
    }

    if (customPermissions.length === 0) {
      setError("Select at least one permission.");
      return;
    }

    await runAction(async () => {
      await request("/api/admin/custom-roles", "POST", {
        name: customName.trim(),
        base_role: customBaseRole,
        permissions: customPermissions,
      });

      setCustomName("");
      setCustomBaseRole("waiter");
      setCustomPermissions(["orders_view"]);
    }, "Custom role created successfully.");
  }

  if (loading) {
    return <main className="page">Checking Owner access...</main>;
  }

  if (!allowed) {
    return (
      <main className="page">
        <div className="panel">
          <h2>Access Restricted</h2>
          <p>{error || "Only the Owner can access this page."}</p>
          <Link href="/operations">Back to Dashboard</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <div style={{ maxWidth: 1100, margin: "auto" }}>
        <Link href="/operations">← Back to Owner Dashboard</Link>

        <div className="panel" style={{ marginTop: 20 }}>
          <span className="eyebrow">OWNER CONTROL PANEL</span>
          <h1>Staff Management</h1>
          <p className="muted">
            Manage staff accounts, roles, access and individual dashboards.
          </p>

          {msg && <p className="notice">{msg}</p>}
          {error && (
            <p className="notice" style={{ color: "crimson" }}>{error}</p>
          )}

          <button className="btn" onClick={loadData} disabled={busy}>
            Refresh Staff List
          </button>
        </div>

        <div className="panel" style={{ marginTop: 20 }}>
          <h2>Add New Staff</h2>

          <label>Full Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Staff full name"
          />

          <label>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@example.com"
          />

          <label>Phone</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10 digit mobile number"
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters, letters and numbers"
          />

          <label>Base Role</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <button className="btn" disabled={busy} onClick={addStaff}>
            {busy ? "Please wait..." : "Create Staff Account"}
          </button>
        </div>

        <div className="panel" style={{ marginTop: 20 }}>
          <h2>All Staff Members ({staff.length})</h2>

          {staff.length === 0 ? (
            <p className="muted">No staff records found.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th align="left">Staff</th>
                    <th align="left">Role</th>
                    <th align="left">Status</th>
                    <th align="left">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((person) => (
                    <tr key={person.id}>
                      <td style={{ padding: "12px 6px" }}>
                        <strong>{person.full_name || "Unnamed Staff"}</strong>
                        <br />
                        <small>{person.email}</small>
                        {person.staff_code && (
                          <>
                            <br />
                            <small>Code: {person.staff_code}</small>
                          </>
                        )}
                      </td>
                      <td>{person.role}</td>
                      <td>
                        {person.is_active ? "Active" : "Inactive"}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button
                            className="btn"
                            onClick={() => openEdit(person)}
                          >
                            Edit
                          </button>

                          <button
                            className="btn"
                            onClick={() => toggleStaff(person)}
                            disabled={busy}
                          >
                            {person.is_active ? "Deactivate" : "Activate"}
                          </button>

                          <Link
                            className="btn"
                            href={`/staff-management/${person.id}`}
                          >
                            View Dashboard
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel" style={{ marginTop: 20 }}>
          <h2>Custom Roles & Permissions</h2>
          <p className="muted">
            Create reusable permission groups for staff roles.
          </p>

          <label>Custom Role Name</label>
          <input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Example: Senior Waiter"
          />

          <label>Base Role</label>
          <select
            value={customBaseRole}
            onChange={(e) => setCustomBaseRole(e.target.value)}
          >
            <option value="manager">Manager</option>
            <option value="cashier">Cashier</option>
            <option value="kitchen">Kitchen Staff</option>
            <option value="waiter">Waiter</option>
          </select>

          <h3>Select Permissions</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {PERMISSIONS.map(([value, label]) => (
              <label key={value} style={{ display: "flex", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={customPermissions.includes(value)}
                  onChange={() => togglePermission(value)}
                />
                {label}
              </label>
            ))}
          </div>

          <button
            className="btn"
            onClick={createCustomRole}
            disabled={busy}
          >
            Create Custom Role
          </button>

          <h3>Existing Custom Roles ({roles.length})</h3>
          {roles.length === 0 ? (
            <p className="muted">No custom roles created yet.</p>
          ) : (
            roles.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: 12,
                  border: "1px solid #8885",
                  borderRadius: 8,
                  marginTop: 10,
                }}
              >
                <strong>{item.name}</strong>
                <p>Base Role: {item.base_role}</p>
                <p>
                  Permissions: {(item.permissions || []).join(", ")}
                </p>
                <p>Status: {item.is_active ? "Active" : "Inactive"}</p>
              </div>
            ))
          )}
        </div>

        {selected && (
          <div className="panel" style={{ marginTop: 20 }}>
            <h2>Edit Staff: {selected.full_name || selected.email}</h2>

            <label>Full Name</label>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />

            <label>Email</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
            />

            <label>Phone</label>
            <input
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />

            <label>Role</label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
            >
              {ROLE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <button className="btn" onClick={saveStaff} disabled={busy}>
              Save Staff Changes
            </button>

            <hr />

            <h3>Reset Staff Password</h3>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
            />

            <button
              className="btn"
              onClick={resetPassword}
              disabled={busy}
            >
              Reset Password
            </button>

            <button
              className="btn"
              onClick={() => setSelected(null)}
              style={{ marginLeft: 8 }}
            >
              Close
            </button>
          </div>
        )}

        <div style={{ margin: "24px 0" }}>
          <Link href="/operations">← Return to Owner Dashboard</Link>
        </div>
      </div>
    </main>
  );
}
