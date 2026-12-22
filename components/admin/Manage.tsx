import { uploadOptimizedImage } from "../../lib/image-optimizer";

"use client";

import { useCallback, useEffect, useState } from "react";
import { inr } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { Banner, Skeleton } from "../ui";

type Item = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  is_available: boolean;
  image_url?: string | null;
};

type RestaurantTable = {
  id: string;
  table_number: number;
  label: string;
  token: string;
  is_active: boolean;
  capacity: number;
  created_at?: string;
};

const MENU_CATEGORIES = [
  "Veg",
  "Non-Veg",
  "Water & Drinks",
  "Snacks",
];

function getError(data: any, fallback: string) {
  return data?.error || data?.message || fallback;
}

async function getAuthHeaders() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) throw error;

  if (!session?.access_token) {
    throw new Error("Sign in required. Please sign in again.");
  }

  return {
    Authorization: `Bearer ${session.access_token}`,
  };
}


// --------------------------------------------------
// MENU PANEL
// --------------------------------------------------

export function MenuPanel() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const [f, setF] = useState({
    name: "",
    desc: "",
    price: "",
    cat: "Veg",
  });

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .order("name");

    if (error) {
      setErr(error.message);
    } else {
      setItems((data as Item[]) || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!imageFile) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(imageFile);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  function resetForm() {
    setEditingItem(null);
    setImageFile(null);
    setPreview("");
    setF({ name: "", desc: "", price: "", cat: "Veg" });

    const input = document.getElementById("m-i") as HTMLInputElement | null;
    if (input) input.value = "";
  }

  function startEdit(item: Item) {
    setErr("");
    setMsg("");
    setEditingItem(item);
    setImageFile(null);

    setF({
      name: item.name,
      desc: item.description || "",
      price: String(item.price),
      cat: MENU_CATEGORIES.includes(item.category || "")
        ? item.category!
        : "Veg",
    });

    const input = document.getElementById("m-i") as HTMLInputElement | null;
    if (input) input.value = "";
  }

  function chooseImage(file?: File) {
    setErr("");
    setMsg("");

    if (!file) {
      setImageFile(null);
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErr("Only PNG, JPG/JPEG and WebP images are allowed.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErr("Image must be 15 MB or smaller.");
      return;
    }

    setImageFile(file);
  }

  async function saveDish(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    setMsg("");

    const price = Number(f.price);

    if (!f.name.trim() || f.price.trim() === "" || !Number.isFinite(price) || price < 0) {
      setErr("Please enter a valid dish name and price.");
      return;
    }

    setUploading(true);
    let uploadedPath: string | null = null;

    try {
      let imageUrl = editingItem?.image_url || null;

      if (imageFile) {
        const uploaded = await uploadOptimizedImage(supabase, "menu-images", "menu", imageFile, { maxDimension: 1600, quality: 0.82 });
        uploadedPath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const dishData = {
        name: f.name.trim(),
        description: f.desc.trim() || null,
        price,
        category: f.cat,
        image_url: imageUrl,
      };

      if (editingItem) {
        const { error } = await supabase
          .from("menu_items")
          .update(dishData)
          .eq("id", editingItem.id);

        if (error) throw error;
        setMsg("Dish updated successfully.");
      } else {
        const { error } = await supabase
          .from("menu_items")
          .insert({ ...dishData, is_available: true });

        if (error) throw error;
        setMsg("Dish added successfully.");
      }

      resetForm();
      await load();
    } catch (error: unknown) {
      if (uploadedPath) {
        await supabase.storage.from("menu-images").remove([uploadedPath]);
      }

      setErr(error instanceof Error ? error.message : "Could not save menu item.");
    } finally {
      setUploading(false);
    }
  }

  async function toggle(item: Item) {
    setErr("");
    setMsg("");

    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);

    if (error) {
      setErr(error.message);
    } else {
      setMsg(item.is_available ? "Dish disabled." : "Dish enabled.");
      await load();
    }
  }

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}
      {msg && <Banner kind="ok" onClose={() => setMsg("")}>{msg}</Banner>}

      <div className="two-col">
        <form className="panel2 form-grid" onSubmit={saveDish}>
          <div className="panel2-head">
            <h2>{editingItem ? "Edit Dish" : "Add a Dish"}</h2>
          </div>

          <label htmlFor="m-n">Dish Name</label>
          <input
            id="m-n"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            required
          />

          <label htmlFor="m-d">Description</label>
          <input
            id="m-d"
            value={f.desc}
            onChange={(e) => setF({ ...f, desc: e.target.value })}
          />

          <label htmlFor="m-c">Category</label>
          <select
            id="m-c"
            value={f.cat}
            onChange={(e) => setF({ ...f, cat: e.target.value })}
          >
            {MENU_CATEGORIES.map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>

          <label htmlFor="m-i">
            {editingItem ? "Change Dish Photo (Optional)" : "Dish Photo"}
          </label>
          <input
            id="m-i"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => chooseImage(e.target.files?.[0])}
          />
          <small className="muted">JPG, PNG or WEBP · Maximum 5 MB</small>

          {(preview || (!imageFile && editingItem?.image_url)) && (
            <div style={{ marginTop: 8 }}>
              <p className="muted">{preview ? "New Image Preview" : "Current Image"}</p>
              <img
                src={preview || editingItem?.image_url || ""}
                alt="Dish preview"
                style={{
                  width: "100%",
                  maxWidth: 260,
                  height: 170,
                  objectFit: "cover",
                  borderRadius: 12,
                }}
              />
              {preview && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setImageFile(null);
                    const input = document.getElementById("m-i") as HTMLInputElement | null;
                    if (input) input.value = "";
                  }}
                >
                  Remove New Image
                </button>
              )}
            </div>
          )}

          <label htmlFor="m-p">Price (₹)</label>
          <input
            id="m-p"
            type="number"
            min="0"
            step="1"
            value={f.price}
            onChange={(e) => setF({ ...f, price: e.target.value })}
            required
          />

          <div className="modal-actions">
            <button className="btn" disabled={uploading}>
              {uploading ? "Saving..." : editingItem ? "Save Changes" : "Add Dish"}
            </button>
            {editingItem && (
              <button type="button" className="btn-outline" disabled={uploading} onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>

        <section className="panel2 flush">
          <div className="panel2-head pad">
            <h2>Menu</h2>
            <span className="muted">{items ? `${items.length} items` : ""}</span>
          </div>

          {!items ? (
            <div style={{ padding: 18 }}><Skeleton h={200} /></div>
          ) : (
            <ul className="list">
              {items.map((item) => (
                <li key={item.id} className={item.is_available ? "" : "dim"}>
                  <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {item.image_url && (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 10 }}
                      />
                    )}
                    <span>
                      <b>{item.name}</b>
                      <small className="sub">
                        {item.category || "Uncategorized"} · {inr(Number(item.price))}
                      </small>
                    </span>
                  </span>

                  <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <button type="button" className="btn-outline" onClick={() => startEdit(item)}>Edit</button>
                    <button type="button" className="btn-outline" onClick={() => toggle(item)}>
                      {item.is_available ? "Disable" : "Enable"}
                    </button>
                  </span>
                </li>
              ))}
              {!items.length && <li><p className="empty-note">No dishes yet.</p></li>}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

// --------------------------------------------------
// TABLES & QR PANEL
// --------------------------------------------------

export function TablesPanel() {
  const [tables, setTables] = useState<RestaurantTable[] | null>(null);
  const [number, setNumber] = useState("");
  const [label, setLabel] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingLabel, setEditingLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [capacity, setCapacity] = useState("4");
const [editingCapacityId, setEditingCapacityId] = useState("");
const [editingCapacity, setEditingCapacity] = useState("4");

  const load = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();

const response = await fetch("/api/tables", {
  method: "GET",
  cache: "no-store",
  headers,
});
      const data = await response.json();

      if (!response.ok) throw new Error(getError(data, "Could not load tables."));
      setTables(data as RestaurantTable[]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load tables.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function menuUrl(table: RestaurantTable) {
    return `${window.location.origin}/menu?table=${encodeURIComponent(String(table.table_number))}&token=${encodeURIComponent(table.token)}`;
  }

  function qrUrl(table: RestaurantTable) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(menuUrl(table))}`;
  }

  async function addTable(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    setMsg("");

    const table_number = Number(number);
    const table_capacity = Number(capacity);

if (
  !Number.isSafeInteger(table_capacity) ||
  table_capacity < 1 ||
  table_capacity > 30
) {
  setErr("Capacity must be between 1 and 30.");
  return;
}

    if (!Number.isSafeInteger(table_number) || table_number < 1) {
      setErr("Enter a valid table number.");
      return;
    }

    setBusy(true);

    try {
      const headers = await getAuthHeaders();

const response = await fetch("/api/tables", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    ...headers,
  },
  body: JSON.stringify({
  table_number,
  label: label.trim(),
  capacity: table_capacity,
}),
});
const data = await response.json();

if (!response.ok) {
  throw new Error(getError(data, "Could not add table."));
}

setNumber("");
setLabel("");
setCapacity("4");
setMsg("Table and QR created successfully.");
await load();

      setNumber("");
      setLabel("");
      setMsg("Table and QR created successfully.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not add table.");
    } finally {
      setBusy(false);
    }
  }

  async function updateTable(
  id: string,
  changes: {
    label?: string;
    is_active?: boolean;
    capacity?: number;
  }
) {
    setErr("");
    setMsg("");
    setBusy(true);

    try {
      const headers = await getAuthHeaders();

const response = await fetch("/api/tables", {
  method: "PATCH",
  headers: {
    "Content-Type": "application/json",
    ...headers,
  },
  body: JSON.stringify({ id, ...changes }),
});

      const data = await response.json();
      if (!response.ok) throw new Error(getError(data, "Could not update table."));

      setEditingId("");
      setMsg("Table updated successfully.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not update table.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTable(table: RestaurantTable) {
    const confirmed = window.confirm(
      `Delete Table ${table.table_number}? This cannot be undone.`
    );
    if (!confirmed) return;

    setErr("");
    setMsg("");
    setBusy(true);

    try {
      const headers = await getAuthHeaders();

const response = await fetch("/api/tables", {
  method: "DELETE",
  headers: {
    "Content-Type": "application/json",
    ...headers,
  },
  body: JSON.stringify({ id: table.id }),
});

      const data = await response.json();
      if (!response.ok) throw new Error(getError(data, "Could not delete table."));

      setMsg("Table deleted.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not delete table.");
    } finally {
      setBusy(false);
    }
  }

  function printQr(table: RestaurantTable) {
    const image = qrUrl(table);
    const url = menuUrl(table);
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      setErr("Please allow pop-ups to print the QR code.");
      return;
    }

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Table ${table.table_number} QR</title>
          <style>
            body{font-family:Arial,sans-serif;text-align:center;padding:30px}
            img{width:280px;height:280px}
            p{overflow-wrap:anywhere}
            @media print{button{display:none}}
          </style>
        </head>
        <body>
          <h1>${table.label || `Table ${table.table_number}`}</h1>
          <img src="${image}" alt="Table QR">
          <p>${url}</p>
          <button onclick="window.print()">Print QR</button>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}
      {msg && <Banner kind="ok" onClose={() => setMsg("")}>{msg}</Banner>}

      <form className="panel2 form-grid" onSubmit={addTable}>
        <div className="panel2-head"><h2>Add Restaurant Table</h2></div>

        <label htmlFor="table-number">Table Number</label>
        <input
          id="table-number"
          type="number"
          min="1"
          step="1"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="Example: 11"
          required
        />

        <label htmlFor="table-label">Table Label (Optional)</label>
        <input
          id="table-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Example: Family Table"
        />

        <label htmlFor="table-capacity">Table Capacity (1–30 Persons)</label>
<input
  id="table-capacity"
  type="number"
  min="1"
  max="30"
  step="1"
  value={capacity}
  onChange={(e) => setCapacity(e.target.value)}
  required
/>

        <div className="modal-actions">
          <button className="btn" disabled={busy}>
            {busy ? "Please wait..." : "Add Table & Generate QR"}
          </button>
        </div>
        <small className="muted">
          Existing table numbers cannot be added again. Their current QR tokens will not be replaced.
        </small>
      </form>

      <section className="panel2 flush">
        <div className="panel2-head pad">
          <h2>Restaurant Tables & QR Codes</h2>
          <span className="muted">{tables ? `${tables.length} tables` : "Loading..."}</span>
        </div>

        {!tables ? (
          <div style={{ padding: 18 }}><Skeleton h={200} /></div>
        ) : tables.length === 0 ? (
          <p className="empty-note" style={{ padding: 18 }}>No tables found.</p>
        ) : (
          <ul className="list">
            {tables.map((table) => (
              <li key={table.id} style={{ alignItems: "flex-start", gap: 16 }}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", flex: 1, minWidth: 0 }}>
                  <img
                    src={qrUrl(table)}
                    alt={`QR for ${table.label}`}
                    loading="lazy"
                    style={{ width: 110, height: 110, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 5 }}
                  />

                  <div style={{ minWidth: 0 }}>
                    <b>{table.label || `Table ${table.table_number}`}</b>
                    <small className="sub">Table #{table.table_number}</small>
                    <small className="sub">{table.is_active ? "Active" : "Inactive"}</small>
                    <small className="sub" style={{ overflowWrap: "anywhere" }}>
                      QR token: {table.token.slice(0, 12)}...
                    </small>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button type="button" className="btn-outline" disabled={busy} onClick={() => printQr(table)}>
                    Print QR
                  </button>

                  <button
                    type="button"
                    className="btn-outline"
                    disabled={busy}
                    onClick={() => updateTable(table.id, { is_active: !table.is_active })}
                  >
                    {table.is_active ? "Deactivate" : "Activate"}
                  </button>

                  <button
                    type="button"
                    className="btn-outline"
                    disabled={busy}
                    onClick={() => {
                      setEditingId(table.id);
                      setEditingLabel(table.label || `Table ${table.table_number}`);
                    }}
                  >
                    Edit Label
                  </button>

<button
  type="button"
  className="btn-outline"
  disabled={busy}
  onClick={() => {
    setEditingCapacityId(table.id);
    setEditingCapacity(String(table.capacity ?? 4));
  }}
>
  Edit Capacity ({table.capacity ?? 4})
</button>

{editingCapacityId === table.id && (
  <div style={{ display: "flex", gap: 6, width: "100%", flexWrap: "wrap" }}>
    <input
      type="number"
      min="1"
      max="30"
      step="1"
      value={editingCapacity}
      onChange={(e) => setEditingCapacity(e.target.value)}
      aria-label="Table capacity"
    />

    <button
      type="button"
      className="btn"
      disabled={
        busy ||
        !Number.isSafeInteger(Number(editingCapacity)) ||
        Number(editingCapacity) < 1 ||
        Number(editingCapacity) > 30
      }
      onClick={() => {
        updateTable(table.id, {
          capacity: Number(editingCapacity),
        });
      }}
    >
      Save Capacity
    </button>

    <button
      type="button"
      className="btn-outline"
      disabled={busy}
      onClick={() => setEditingCapacityId("")}
    >
      Cancel
    </button>
  </div>
)}


                  <button type="button" className="btn-outline" disabled={busy} onClick={() => deleteTable(table)}>
                    Delete
                  </button>

                  {editingId === table.id && (
                    <div style={{ display: "flex", gap: 6, width: "100%" }}>
                      <input
                        value={editingLabel}
                        onChange={(e) => setEditingLabel(e.target.value)}
                        aria-label="New table label"
                      />
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || !editingLabel.trim()}
                        onClick={() => updateTable(table.id, { label: editingLabel.trim() })}
                      >
                        Save
                      </button>
                      <button type="button" className="btn-outline" onClick={() => setEditingId("")}>
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// --------------------------------------------------
// SETTINGS PANEL
// --------------------------------------------------

export function SettingsPanel() {
  const [f, setF] = useState({
    name: "MY RESTAURANT",
    phone: "",
    address: "",
    eta: "20",
    enabled: true,
  });

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase
      .from("restaurant_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setErr(error.message);
          return;
        }

        if (data) {
          setF({
            name: data.restaurant_name || "MY RESTAURANT",
            phone: data.phone || "",
            address: data.address || "",
            eta: String(data.default_eta_minutes || 20),
            enabled: data.ordering_enabled,
          });
        }
      });
  }, []);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    setMsg("");

    const { error } = await supabase
      .from("restaurant_settings")
      .upsert({
        id: 1,
        restaurant_name: f.name,
        phone: f.phone,
        address: f.address,
        default_eta_minutes: Number(f.eta),
        ordering_enabled: f.enabled,
      });

    if (error) {
      setErr(error.message);
    } else {
      setMsg("Restaurant settings saved.");
    }
  }

  return (
    <form className="panel2 form-grid narrow" onSubmit={save}>
      <div className="panel2-head"><h2>Restaurant Settings</h2></div>

      {err && <Banner kind="error">{err}</Banner>}
      {msg && <Banner kind="ok">{msg}</Banner>}

      <label htmlFor="r-n">Restaurant Name</label>
      <input id="r-n" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />

      <label htmlFor="r-p">Contact Phone</label>
      <input id="r-p" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />

      <label htmlFor="r-a">Address</label>
      <input id="r-a" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />

      <label htmlFor="r-e">Default Preparation Time (Minutes)</label>
      <input
        id="r-e"
        type="number"
        min="1"
        max="240"
        value={f.eta}
        onChange={(e) => setF({ ...f, eta: e.target.value })}
      />

      <label className="check">
        <input
          type="checkbox"
          checked={f.enabled}
          onChange={(e) => setF({ ...f, enabled: e.target.checked })}
        />
        Accept Customer Orders
      </label>

      <div className="modal-actions">
        <button className="btn">Save Settings</button>
      </div>
    </form>
  );
}
