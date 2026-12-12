
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";

type Item = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category?: string | null;
  image_url?: string | null;
};

declare global {
  interface Window {
    Razorpay?: new (options: any) => { open: () => void };
  }
}

const MENU_CATEGORIES = [
  "Veg",
  "Non-Veg",
  "Water & Drinks",
  "Snacks",
];

export default function Menu() {
  const [items, setItems] = useState<Item[]>([]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [table, setTable] = useState("");
  const [token, setToken] = useState("");
  const [category, setCategory] = useState("All");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [mobile, setMobile] = useState("");
  const [method, setMethod] = useState("razorpay");
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search);

    setTable(p.get("table") || "");
    setToken(p.get("token") || "");

    const saved = localStorage.getItem("mr_customer");

    if (saved) {
      try {
        const c = JSON.parse(saved);
        setCustomerName(c.name || "");
        setMobile(c.mobile || "");
      } catch {}
    }

    Promise.all([
      supabase
        .from("menu_items")
        .select("id,name,description,price,category,image_url")
        .eq("is_available", true)
        .order("name"),

      supabase
        .from("restaurant_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle(),
    ]).then(([a, b]) => {
      if (a.error) {
        setMsg(a.error.message);
        console.error("Menu loading error:", a.error);
      } else {
        setItems((a.data || []) as Item[]);
      }

      if (b.error) {
        console.error("Settings loading error:", b.error);
      } else {
        setSettings(b.data);
      }
    });
  }, []);

  const filtered = items.filter((item) => {
    return category === "All" || item.category === category;
  });

  const total = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum + (qty[item.id] || 0) * Number(item.price),
        0
      ),
    [items, qty]
  );

  async function order() {
    const lines = items
      .filter((item) => (qty[item.id] || 0) > 0)
      .map((item) => ({
        menu_item_id: item.id,
        quantity: qty[item.id],
      }));

    if (!lines.length) {
      setMsg("Please add an item to your cart.");
      return;
    }

    if (!token || !table) {
      setMsg(
        "Ordering is available only by scanning an active table QR inside the restaurant."
      );
      return;
    }

    if (
      !customerName.trim() ||
      !/^[6-9]\d{9}$/.test(mobile)
    ) {
      setMsg(
        "Enter customer name and a valid 10-digit Indian mobile number."
      );
      return;
    }

    localStorage.setItem(
      "mr_customer",
      JSON.stringify({
        name: customerName.trim(),
        mobile,
      })
    );

    setBusy(true);
    setMsg("");

    try {
      const r = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table_number: Number(table),
          table_token: token,
          items: lines,
          customer_name: customerName.trim(),
          customer_mobile: mobile,
          payment_method: method,
        }),
      });

      const j = await r.json();

      if (!r.ok) {
        throw Error(j.error || "Could not create order");
      }

      if (method === "cash") {
        location.href = `/track/${j.order_id}`;
        return;
      }

      const loadCheckout = () =>
        new Promise<void>((resolve, reject) => {
          if (window.Razorpay) {
            resolve();
            return;
          }

          const script = document.createElement("script");
          script.src =
            "https://checkout.razorpay.com/v1/checkout.js";

          script.onload = () => resolve();
          script.onerror = () =>
            reject(
              new Error("Could not load Razorpay Checkout.")
            );

          document.body.appendChild(script);
        });

      await loadCheckout();

      if (!window.Razorpay) {
        throw Error("Razorpay Checkout unavailable.");
      }

      new window.Razorpay({
        ...j.razorpay,
        key: j.razorpay.key_id,

        handler: async (response: any) => {
          try {
            const vr = await fetch("/api/payments/verify", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                order_id: j.order_id,
                ...response,
              }),
            });

            const vj = await vr.json();

            if (!vr.ok) {
              throw Error(
                vj.error || "Payment verification pending"
              );
            }

            location.href = `/track/${j.order_id}`;
          } catch (e: any) {
            setMsg(
              `${e.message}. Please do not pay again; ask staff to verify.`
            );
            setBusy(false);
          }
        },

        modal: {
          ondismiss: () => {
            location.href = `/track/${j.order_id}`;
          },
        },

        theme: { color: "#ed6a35" },
      }).open();

      setBusy(false);
    } catch (e: any) {
      setMsg(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="page-head">
        <Link className="brand" href="/">
          <span className="brand-mark">M</span>
          <span>
            MY <span className="brand-accent">RESTAURANT</span>
            <small>GOOD FOOD. GOOD MOOD.</small>
          </span>
        </Link>

        <span className="status">
          {table ? `TABLE ${table}` : "SCAN TABLE QR"}
        </span>
      </div>

      <div className="panel">
        <span className="eyebrow">FRESH FROM OUR KITCHEN</span>
        <h1>
          Our menu<span className="brand-accent">.</span>
        </h1>
        <p className="muted">
          Fresh food, drinks and snacks prepared for you.
        </p>
      </div>

      {!token && (
        <p className="notice error">
          Ordering is disabled without a valid table QR.
          Please scan the QR placed on your restaurant table.
        </p>
      )}

      {settings?.ordering_enabled === false && (
        <p className="notice error">
          Online ordering is temporarily paused by the restaurant.
        </p>
      )}

      <div className="tabs">
        {["All", ...MENU_CATEGORIES].map((c) => (
          <button
            key={c}
            className={`btn ${category === c ? "active" : ""}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="menu-layout">
        <section className="menu-items">
          {filtered.map((item) => (
            <article className="food-card" key={item.id}>
              {item.image_url ? (
                <img
                  className="food-photo"
                  src={item.image_url}
                  alt={item.name}
                />
              ) : (
                <div className="food-photo food-placeholder">
                  {item.category === "Non-Veg"
                    ? "🍗"
                    : item.category === "Water & Drinks"
                      ? "🥤"
                      : item.category === "Snacks"
                        ? "🍟"
                        : "🥗"}
                </div>
              )}

              <span className="eyebrow">
                {item.category || "MENU"}
              </span>

              <h3>{item.name}</h3>

              <p>
                {item.description ||
                  "Prepared fresh in our kitchen."}
              </p>

              <div className="row-between">
                <b className="price">
                  ₹{Number(item.price).toFixed(0)}
                </b>

                <div className="qty">
                  <button
                    onClick={() =>
                      setQty((q) => ({
                        ...q,
                        [item.id]: Math.max(
                          0,
                          (q[item.id] || 0) - 1
                        ),
                      }))
                    }
                  >
                    −
                  </button>

                  <b>{qty[item.id] || 0}</b>

                  <button
                    onClick={() =>
                      setQty((q) => ({
                        ...q,
                        [item.id]: (q[item.id] || 0) + 1,
                      }))
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            </article>
          ))}

          {!filtered.length && (
            <p className="empty-note">
              No dishes available in this category.
            </p>
          )}
        </section>

        <aside className="panel cart">
          <h2>Your order</h2>

          <label>Customer name</label>
          <input
            value={customerName}
            onChange={(e) =>
              setCustomerName(e.target.value)
            }
            placeholder="Your full name"
          />

          <label>Mobile number</label>
          <input
            inputMode="numeric"
            maxLength={10}
            value={mobile}
            onChange={(e) =>
              setMobile(
                e.target.value.replace(/\D/g, "").slice(0, 10)
              )
            }
            placeholder="10-digit mobile number"
          />

          <p className="muted">
            Your details are saved on this device for quicker
            next visit (no OTP).
          </p>

          {items
            .filter((item) => qty[item.id] > 0)
            .map((item) => (
              <div className="cart-row" key={item.id}>
                <span>
                  {qty[item.id]} × {item.name}
                </span>
                <b>
                  ₹
                  {(
                    qty[item.id] * Number(item.price)
                  ).toFixed(0)}
                </b>
              </div>
            ))}

          <div className="cart-row">
            <b>Total</b>
            <b>₹{total.toFixed(0)}</b>
          </div>

          <label>Payment method</label>

          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="razorpay">
              UPI / Card via Razorpay
            </option>
            <option value="cash">Cash at counter</option>
          </select>

          <button
            className="btn"
            style={{ width: "100%", marginTop: 15 }}
            disabled={
              busy ||
              total === 0 ||
              !token ||
              settings?.ordering_enabled === false
            }
            onClick={order}
          >
            {busy
              ? "Please wait…"
              : method === "cash"
                ? `Place cash order · ₹${total.toFixed(0)}`
                : `Pay ₹${total.toFixed(0)} & place order →`}
          </button>

          {msg && <p className="muted error">{msg}</p>}

          <p className="muted">
            Cash orders are sent to the kitchen after staff
            confirms payment at the counter.
          </p>
        </aside>
      </div>
    </main>
  );
}
