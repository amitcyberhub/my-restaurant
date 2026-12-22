
"use client";
import { useEffect, useState } from "react";
import ThemeToggle from "../../components/ThemeToggle";
import { supabase } from "../../lib/supabase";
import { uploadOptimizedImage } from "../../lib/image-optimizer";
import Link from "next/link";

const FOOD_LIBRARY = [
  { name: "Paneer Butter Masala", url: "/food-library/paneer-butter-masala.webp" },
  { name: "Shahi Paneer", url: "/food-library/shahi-paneer.webp" },
  { name: "Dal Makhani", url: "/food-library/dal-makhani.webp" },
  { name: "Chole Masala", url: "/food-library/chole-masala.webp" },
  { name: "Kadai Paneer", url: "/food-library/kadai-paneer.webp" },
  { name: "Veg Biryani", url: "/food-library/veg-biryani.webp" },
  { name: "Jeera Rice", url: "/food-library/jeera-rice.webp" },
  { name: "Garlic Naan", url: "/food-library/garlic-naan.webp" },
  { name: "Tandoori Roti", url: "/food-library/tandoori-roti.webp" },
  { name: "Masala Dosa", url: "/food-library/masala-dosa.webp" },
  { name: "Samosa", url: "/food-library/samosa.webp" },
  { name: "Paneer Tikka", url: "/food-library/paneer-tikka.webp" },
  { name: "Spring Rolls", url: "/food-library/spring-rolls.webp" },
  { name: "French Fries", url: "/food-library/french-fries.webp" },
  { name: "Veg Pizza", url: "/food-library/veg-pizza.webp" },
  { name: "Chicken Biryani", url: "/food-library/chicken-biryani.webp" },
  { name: "Butter Chicken", url: "/food-library/butter-chicken.webp" },
  { name: "Chicken Tikka", url: "/food-library/chicken-tikka.webp" },
  { name: "Grilled Sandwich", url: "/food-library/grilled-sandwich.webp" },
  { name: "Mint Lime Cooler", url: "/food-library/mint-lime-cooler.webp" },
];

type Item = {
  id: string;
  image_url?: string | null;
  name: string;
  category: string;
  price: number;
  is_available: boolean;
  description: string | null;
  stock_quantity: number | null;
  is_new: boolean;
  prep_minutes: number;
  smart_tags: string[];
  menu_code?: string | null;
};

type Table = {
  id: string;
  table_number: number;
  label: string;
  token: string;
  is_active: boolean;
  occupancy_status: string;
  capacity: number;
};

export default function ManagerControl() {
  const [token, setToken] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [menuSearch, setMenuSearch] = useState("");
  const [tableSearch, setTableSearch] = useState("");
    // Owner role and reservation payment settings
  const [role, setRole] = useState("");

  const [bookingFee, setBookingFee] = useState("0");
  const [paymentMode, setPaymentMode] = useState("none");
  const [customAmount, setCustomAmount] = useState("0");

  const [paymentSettingsLoading, setPaymentSettingsLoading] = useState(false);
  const [paymentSettingsSaving, setPaymentSettingsSaving] = useState(false);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Veg");
  const [desc, setDesc] = useState("");

  const [tableNo, setTableNo] = useState("");
  const [tableCapacity, setTableCapacity] = useState("4");

  const [editingCapacityId, setEditingCapacityId] = useState("");
  const [editingCapacity, setEditingCapacity] = useState("4");

  const [stock, setStock] = useState("");
  const [tags, setTags] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [prep, setPrep] = useState("15");
  const [newImage, setNewImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async (t = token) => {
    if (!t) return;

    const h = { Authorization: `Bearer ${t}` };

    const [a, b] = await Promise.all([
      fetch("/api/features/manager/menu", { headers: h }),
      fetch("/api/features/manager/tables", { headers: h }),
    ]);

    const x = await a.json();
    const y = await b.json();

    if (!a.ok || !b.ok) {
      setMsg(x.error || y.error);
      return;
    }

    setItems(x.items || []);
    setTables(y.tables || []);
  };

    const loadPaymentSettings = async (accessToken: string) => {
    setPaymentSettingsLoading(true);

    try {
      const response = await fetch(
        "/api/features/reservation-payment-settings",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setMsg(result.error || "Could not load payment settings.");
        return;
      }

      setBookingFee(String(result.settings.booking_fee ?? 0));
      setPaymentMode(result.settings.payment_mode || "none");
      setCustomAmount(String(result.settings.custom_amount ?? 0));
    } catch {
      setMsg("Could not load reservation payment settings.");
    } finally {
      setPaymentSettingsLoading(false);
    }
  };
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        location.href = "/login";
        return;
      }
    const accessToken = data.session.access_token;
    setToken(accessToken);

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.session.user.id)
      .single();

    if (error || !profile) {
      setMsg("Could not identify your staff role.");
      return;
    }

    setRole(profile.role);

    load(accessToken);

    if (profile.role === "owner") {
      loadPaymentSettings(accessToken);
    }
  });
}, []);

  const uploadMenuImage = async (file: File) => {
    try {
      const uploaded = await uploadOptimizedImage(
        supabase,
        "restaurant-media",
        "menu",
        file,
        { maxDimension: 1600, quality: 0.82 }
      );

      setMsg(
        `Image uploaded${uploaded.optimized ? " and optimized" : ""}.`
      );

      return uploaded.url;
    } catch (error: any) {
      setMsg(error.message || "Image upload failed.");
      return null;
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();

    const r = await fetch("/api/features/manager/menu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name,
        price: Number(price),
        category,
        description: desc,
        image_url: newImage || null,
        stock_quantity: stock === "" ? null : Number(stock),
        smart_tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
        is_new: isNew,
        prep_minutes: Number(prep),
      }),
    });

    const j = await r.json();

    setMsg(r.ok ? "Dish added." : j.error);

    if (r.ok) {
      setName("");
      setPrice("");
      setDesc("");
      setStock("");
      setTags("");
      setNewImage("");
      setIsNew(false);
      load();
    }
  };

  // Create a new table with selected capacity
  const addTable = async () => {
    const number = Number(tableNo);
    const capacityValue = Number(tableCapacity);

    if (!Number.isSafeInteger(number) || number < 1) {
      setMsg("Enter a valid table number.");
      return;
    }

    if (
      !Number.isSafeInteger(capacityValue) ||
      capacityValue < 1 ||
      capacityValue > 30
    ) {
      setMsg("Capacity must be between 1 and 30.");
      return;
    }

    const r = await fetch("/api/features/manager/tables", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        table_number: number,
        capacity: capacityValue,
      }),
    });

    const j = await r.json();

    setMsg(r.ok ? "Table QR created successfully." : j.error);

    if (r.ok) {
      setTableNo("");
      setTableCapacity("4");
      await load();
    }
  };

  // Update capacity of an existing table
  const saveTableCapacity = async (tableId: string) => {
    const capacityValue = Number(editingCapacity);

    if (
      !Number.isSafeInteger(capacityValue) ||
      capacityValue < 1 ||
      capacityValue > 30
    ) {
      setMsg("Capacity must be between 1 and 30.");
      return;
    }

    const r = await fetch("/api/features/manager/tables", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: tableId,
        capacity: capacityValue,
      }),
    });

    const j = await r.json();

    if (!r.ok) {
      setMsg(j.error || "Capacity update failed.");
      return;
    }

    setMsg("Table capacity updated successfully.");
    setEditingCapacityId("");
    await load();
  };

  const savePaymentSettings = async () => {
    const fee = Number(bookingFee);
    const amount = Number(customAmount);

    if (!Number.isFinite(fee) || fee < 0 || fee > 10000000) {
      setMsg("Enter a valid Table Booking Fee.");
      return;
    }

    if (!Number.isFinite(amount) || amount < 0 || amount > 10000000) {
      setMsg("Enter a valid Custom Amount.");
      return;
    }

    if ((paymentMode === "fixed" || paymentMode === "per_person") && amount <= 0) {
      setMsg("Custom Amount must be greater than zero for this mode.");
      return;
    }

    setPaymentSettingsSaving(true);
    try {
      const response = await fetch("/api/features/reservation-payment-settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          booking_fee: fee,
          payment_mode: paymentMode,
          custom_amount: amount,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        setMsg(result.error || "Could not save payment settings.");
        return;
      }

      setBookingFee(String(result.settings.booking_fee ?? fee));
      setPaymentMode(result.settings.payment_mode || paymentMode);
      setCustomAmount(String(result.settings.custom_amount ?? amount));
      setMsg("Reservation payment settings saved successfully.");
    } catch {
      setMsg("Could not save reservation payment settings.");
    } finally {
      setPaymentSettingsSaving(false);
    }
  };

  const toggle = async (i: Item) => {
    const r = await fetch("/api/features/manager/menu", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: i.id,
        is_available: !i.is_available,
      }),
    });

    const j = await r.json();

    if (!r.ok) setMsg(j.error);

    load();
  };

  const filteredItems = items.filter((item) => {
    const query = menuSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      item.name.toLowerCase().includes(query) ||
      String(item.menu_code || "").toLowerCase().includes(query) ||
      item.id.toLowerCase().includes(query)
    );
  });

  const filteredTables = tables.filter((table) =>
    String(table.table_number).includes(tableSearch.trim())
  );

  const toggleTable = async (t: Table) => {
    const r = await fetch("/api/features/manager/tables", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: t.id,
        is_active: !t.is_active,
      }),
    });

    const j = await r.json();

    if (!r.ok) setMsg(j.error);

    load();
  };

  return (
    <main className="page manager-glass-page">
      <div className="manager-topbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap", marginBottom: "22px" }}>
        <Link href="/operations">← Back to Operations</Link>
        <ThemeToggle />
      </div>

      <span className="eyebrow">OWNER / MANAGER CONTROL CENTER</span>

      <h1>Restaurant Management</h1>
      <p className="manager-subtitle">Manage your menu, tables, QR access and reservation payment settings from one workspace.</p>

      {msg && <p className="notice">{msg}</p>}

      <nav className="manager-section-nav" aria-label="Restaurant management sections"><a href="/admin/website-content">Homepage Content Studio ↗</a><a href="/admin/photos">Website Photo Gallery ↗</a><a href="#menu-management">Menu Management</a><a href="#table-qr-management">Table QR Creation</a><a href="#menu-catalogue">Dish & Photo Library</a><a href="#table-management">Table Management</a></nav><div className="admin-grid">
        <form id="menu-management" className="panel manager-module" onSubmit={add}>
          <h2>Add Menu Dish</h2>

          <label>Dish Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <label>Description</label>
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />

          <label>Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option>Veg</option>
            <option>Non-Veg</option>
            <option>Water & Drinks</option>
            <option>Snacks</option>
          </select>

          <label>Food Cover Image (PNG, JPG, WebP · max 15 MB)</label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;

              setUploading(true);
              const url = await uploadMenuImage(f);
              setUploading(false);

              if (url) setNewImage(url);
            }}
          />

          {newImage && (
            <img
              src={newImage}
              alt="New dish preview"
              style={{
                width: 120,
                height: 90,
                objectFit: "cover",
                borderRadius: 8,
              }}
            />
          )}

          <label>Or choose a starter food image (20 included)</label>
          <select
            value={newImage}
            onChange={(e) => setNewImage(e.target.value)}
          >
            <option value="">Choose later / no image</option>
            {FOOD_LIBRARY.map((f) => (
              <option key={f.url} value={f.url}>
                {f.name}
              </option>
            ))}
          </select>

          {newImage && (
            <img
              src={newImage}
              alt="Selected starter food image"
              style={{
                width: 120,
                height: 90,
                objectFit: "cover",
                borderRadius: 8,
              }}
            />
          )}

          <label>Price (₹)</label>
          <input
            type="number"
            min="0"
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />

          <label>Stock Quantity (blank = unlimited)</label>
          <input
            type="number"
            min="0"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          />

          <label>Smart Tags (comma separated)</label>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Bestseller, Spicy, Chef Special"
          />

          <label>Preparation Minutes</label>
          <input
            type="number"
            min="1"
            max="240"
            value={prep}
            onChange={(e) => setPrep(e.target.value)}
          />

          <label>
            <input
              type="checkbox"
              checked={isNew}
              onChange={(e) => setIsNew(e.target.checked)}
            />
            Mark as new dish
          </label>

          <button className="btn" disabled={uploading}>
            {uploading ? "Uploading image…" : "Add Dish"}
          </button>
        </form>

        <div id="table-qr-management" className="panel manager-module">
          <span className="manager-section-kicker">TABLE QR WORKSPACE</span><h2>Table QR Creation</h2>

          <label>New Table Number</label>
          <input
            type="number"
            min="1"
            value={tableNo}
            onChange={(e) => setTableNo(e.target.value)}
          />

          <label>Table Capacity (1–30 Persons)</label>
          <input
            type="number"
            min="1"
            max="30"
            step="1"
            value={tableCapacity}
            onChange={(e) => setTableCapacity(e.target.value)}
          />

          <button
            type="button"
            className="btn"
            onClick={addTable}
            disabled={
              !Number.isSafeInteger(Number(tableCapacity)) ||
              Number(tableCapacity) < 1 ||
              Number(tableCapacity) > 30
            }
          >
            Create Table QR
          </button>

          <p className="muted">
            Existing table tokens are kept. New QR links use the existing /menu QR format.
          </p>
        </div>
      </div>

      {role === "owner" && (
        <div className="panel" style={{ marginTop: 20 }}>
          <h2>Table Booking Payment Settings</h2>
          <p className="muted">
            Only the Owner can change these settings. New reservations will use the saved settings;
            existing reservations keep their already saved amounts.
          </p>

          {paymentSettingsLoading ? (
            <p className="muted">Loading payment settings…</p>
          ) : (
            <>
              <label>Table Booking Fee (₹)</label>
              <input
                type="number"
                min="0"
                max="10000000"
                step="0.01"
                value={bookingFee}
                onChange={(e) => setBookingFee(e.target.value)}
              />
              <small className="muted">
                One common booking fee for every reservation, regardless of guest count.
              </small>

              <label style={{ display: "block", marginTop: 14 }}>Advance Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
              >
                <option value="none">No Advance Payment</option>
                <option value="half">Half Payment (50% of Booking Fee)</option>
                <option value="full">Full Payment (100% of Booking Fee)</option>
                <option value="fixed">Custom Fixed Advance Amount</option>
                <option value="per_person">Custom Advance Amount Per Person</option>
              </select>

              {(paymentMode === "fixed" || paymentMode === "per_person") && (
                <>
                  <label style={{ display: "block", marginTop: 14 }}>
                    {paymentMode === "fixed" ? "Custom Fixed Advance (₹)" : "Custom Advance Per Person (₹)"}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max="10000000"
                    step="0.01"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                  />
                  {paymentMode === "per_person" && (
                    <small className="muted">
                      Advance is calculated as this amount multiplied by the number of guests.
                    </small>
                  )}
                </>
              )}

              <p className="muted" style={{ marginTop: 14 }}>
                {paymentMode === "none" && "Customer pays no advance for the table booking."}
                {paymentMode === "half" && `Advance preview: ₹${(Math.max(0, Number(bookingFee) || 0) * 0.5).toFixed(2)} (50% of booking fee).`}
                {paymentMode === "full" && `Advance preview: ₹${(Math.max(0, Number(bookingFee) || 0)).toFixed(2)} (100% of booking fee).`}
                {paymentMode === "fixed" && `Advance preview: ₹${(Math.max(0, Number(customAmount) || 0)).toFixed(2)} per reservation.`}
                {paymentMode === "per_person" && `Advance preview: ₹${(Math.max(0, Number(customAmount) || 0)).toFixed(2)} per guest; final advance depends on guest count.`}
              </p>

              <button
                type="button"
                className="btn"
                onClick={savePaymentSettings}
                disabled={paymentSettingsSaving || paymentSettingsLoading}
              >
                {paymentSettingsSaving ? "Saving…" : "Save Payment Settings"}
              </button>
            </>
          )}
        </div>
      )}

      <section id="menu-catalogue" className="panel manager-module">
        <div className="manager-section-heading">
          <div>
            <span className="manager-section-kicker">DISH & PHOTO LIBRARY</span>
            <h2>Menu Management</h2>
          </div>
          <span className="manager-count">{filteredItems.length} / {items.length} dishes</span>
        </div>
        <input
          className="manager-search"
          type="search"
          value={menuSearch}
          onChange={(e) => setMenuSearch(e.target.value)}
          placeholder="Search dish name, Menu Code or item ID…"
          aria-label="Search menu by dish name, menu code or item ID"
        />

        {filteredItems.length === 0 ? (
          <p className="muted manager-empty">No menu items match this search.</p>
        ) : filteredItems.map((i) => (
          <div className="cart-row" key={i.id}>
            <span>
              {i.image_url && (
                <img
                  src={i.image_url}
                  alt={i.name}
                  style={{
                    width: 76,
                    height: 62,
                    objectFit: "cover",
                    borderRadius: 7,
                    display: "block",
                    marginBottom: 8,
                  }}
                />
              )}

              <b>{i.name}</b>
              <br />

              <label>Choose starter image</label>
              <select
                defaultValue=""
                onChange={async (e) => {
                  const url = e.target.value;
                  if (!url) return;

                  const r = await fetch("/api/features/manager/menu", {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      id: i.id,
                      image_url: url,
                    }),
                  });

                  const j = await r.json();
                  setMsg(
                    r.ok
                      ? "Starter food image assigned."
                      : j.error
                  );

                  if (r.ok) load();
                }}
              >
                <option value="">Select one of 20 images</option>
                {FOOD_LIBRARY.map((f) => (
                  <option key={f.url} value={f.url}>
                    {f.name}
                  </option>
                ))}
              </select>

              <label>Or upload / replace Food Image</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;

                  setUploading(true);
                  const url = await uploadMenuImage(f);
                  setUploading(false);

                  if (!url) return;

                  const r = await fetch("/api/features/manager/menu", {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      id: i.id,
                      image_url: url,
                    }),
                  });

                  const j = await r.json();
                  setMsg(
                    r.ok ? "Food image updated." : j.error
                  );

                  if (r.ok) load();
                }}
              />

              <small className="muted">
                · {i.category} · ₹{i.price} · Stock:{" "}
                {i.stock_quantity === null
                  ? "Unlimited"
                  : i.stock_quantity}{" "}
                · Prep: {i.prep_minutes}m {i.is_new ? "· NEW" : ""}
              </small>

              <br />

              <small>{(i.smart_tags || []).join(" · ")}</small>

              <br />

              <label>Stock</label>
              <input
                type="number"
                min="0"
                defaultValue={i.stock_quantity ?? ""}
                placeholder="Unlimited"
                onBlur={async (e) => {
                  const raw = e.target.value;

                  const r = await fetch("/api/features/manager/menu", {
                    method: "PATCH",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      id: i.id,
                      stock_quantity:
                        raw === "" ? null : Number(raw),
                    }),
                  });

                  const j = await r.json();

                  if (!r.ok) setMsg(j.error);
                  else load();
                }}
              />
            </span>

            <button className="btn" onClick={() => toggle(i)}>
              {i.is_available ? "Disable" : "Enable"}
            </button>
          </div>
        ))}
      </section>

      <section id="table-management" className="panel manager-module">
        <div className="manager-section-heading">
          <div>
            <span className="manager-section-kicker">FLOOR & CAPACITY MANAGEMENT</span>
            <h2>Restaurant Tables</h2>
          </div>
          <span className="manager-count">{filteredTables.length} / {tables.length} tables</span>
        </div>
        <input
          className="manager-search"
          type="search"
          value={tableSearch}
          onChange={(e) => setTableSearch(e.target.value)}
          placeholder="Search by table number…"
          aria-label="Search tables by table number"
        />

        {filteredTables.length === 0 ? (
          <p className="muted manager-empty">No tables match this search.</p>
        ) : filteredTables.map((t) => {
          const url = `${location.origin}/menu?table=${t.table_number}&token=${t.token}`;

          return (
            <div className="cart-row" key={t.id}>
              <div>
                <b>Table {t.table_number}</b>

                <small className="muted">
                  {" "}· {t.is_active ? "Active" : "Inactive"}
                  {" "}· {t.occupancy_status || "available"}
                  {" "}· Capacity: {t.capacity ?? 4} Persons
                </small>

                <br />

                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setEditingCapacityId(t.id);
                    setEditingCapacity(String(t.capacity ?? 4));
                  }}
                >
                  Edit Capacity
                </button>

                {editingCapacityId === t.id && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      step="1"
                      value={editingCapacity}
                      onChange={(e) => setEditingCapacity(e.target.value)}
                      aria-label="Edit table capacity"
                    />

                    <button
                      type="button"
                      className="btn"
                      disabled={
                        !Number.isSafeInteger(Number(editingCapacity)) ||
                        Number(editingCapacity) < 1 ||
                        Number(editingCapacity) > 30
                      }
                      onClick={() => saveTableCapacity(t.id)}
                    >
                      Save Capacity
                    </button>

                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setEditingCapacityId("")}
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <br />

                <select
                  value={t.occupancy_status || "available"}
                  onChange={async (e) => {
                    const r = await fetch("/api/features/manager/tables", {
                      method: "PATCH",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({
                        id: t.id,
                        occupancy_status: e.target.value,
                      }),
                    });

                    const j = await r.json();

                    if (!r.ok) setMsg(j.error);

                    load();
                  }}
                >
                  <option value="available">Available</option>
                  <option value="occupied">Occupied</option>
                  <option value="reserved">Reserved</option>
                  <option value="cleaning">Cleaning</option>
                </select>

                <br />

                <a
                  href={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open QR
                </a>

                {" · "}

                <a
                  href={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`${location.origin}/table-service?table=${t.table_number}&token=${t.token}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Service QR (waiter / bill)
                </a>
              </div>

              <button className="btn" onClick={() => toggleTable(t)}>
                {t.is_active ? "Deactivate" : "Activate"}
              </button>
            </div>
          );
        })}
      </section>
    </main>
  );
}



