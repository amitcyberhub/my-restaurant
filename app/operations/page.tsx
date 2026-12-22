"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import ThemeToggle from "../../components/ThemeToggle";
import {
  LayoutDashboard,
  ClipboardList,
  MessageSquareWarning,
  ChartNoAxesCombined,
  Settings,
  Users,
  CalendarClock,
  ClipboardCheck,
  ReceiptText,
  Sparkles,
  Activity,
  Globe,
  LogOut,
  UtensilsCrossed,
} from "lucide-react";

type Order = {
  id: string;
  table_number: number;
  status: string;
  total: number;
  payment_status: string;
  payment_method: string;
  eta_minutes: number | null;
  estimated_ready_at: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  special_instructions?: string | null;
  created_at: string;
  order_items: {
    quantity: number;
    unit_price: number;
    menu_items: { name: string } | null;
  }[];
};

type Complaint = {
  id: string;
  order_id: string;
  customer_name: string;
  customer_mobile: string;
  category: string;
  details: string;
  status: string;
  resolution_notes: string | null;
  created_at: string;
};

type MyActivity = {
  id: string;
  action: string;
  order_id: string | null;
  details: Record<string, any>;
  created_at: string;
};

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  kitchen: "Kitchen",
  waiter: "Waiter",
};

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

const timeLabel = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

const statusLabel = (value: string) =>
  String(value || "unknown").replaceAll("_", " ").toUpperCase();

export default function Operations() {
  const [role, setRole] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [sound, setSound] = useState(false);
  const [desktopAlerts, setDesktopAlerts] = useState(false);
  const [lastSynced, setLastSynced] = useState("");
  const [alertCount, setAlertCount] = useState(0);
  const [activityPeriod, setActivityPeriod] = useState<"daily" | "monthly">("daily");
  const [myActivity, setMyActivity] = useState<MyActivity[]>([]);
  const [activityLabel, setActivityLabel] = useState("");
  const [activityLoading, setActivityLoading] = useState(false);
  const [waiterAlert, setWaiterAlert] = useState("");
  const [etaByOrder, setEtaByOrder] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const audio = useRef<AudioContext | null>(null);
  const orderSnapshot = useRef<Map<string, string> | null>(null);
  const notifiedEvents = useRef<Set<string>>(new Set());
  const requestInFlight = useRef(false);

  const owner = role === "owner";
  const manager = role === "manager";
  const supervisor = owner || manager;
  const allowed = ["owner", "manager", "cashier", "kitchen", "waiter"].includes(role);

  const heading = owner
    ? "Owner Dashboard"
    : manager
      ? "Manager Dashboard"
      : `${ROLE_LABELS[role] || "Staff"} Dashboard`;

  const beep = (kind: "waiter" | "food" | "table" = "food") => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as any).webkitAudioContext;

      if (!Ctx) return;

      const ctx = audio.current || new Ctx();
      audio.current = ctx;

      if (ctx.state === "suspended") void ctx.resume();

      const now = ctx.currentTime;
      const patterns = {
        waiter: [{ hz: 1046, at: 0, duration: 0.13 }, { hz: 1396, at: 0.18, duration: 0.13 }, { hz: 1760, at: 0.36, duration: 0.22 }],
        food: [{ hz: 660, at: 0, duration: 0.16 }, { hz: 880, at: 0.22, duration: 0.16 }, { hz: 1175, at: 0.44, duration: 0.24 }],
        table: [{ hz: 523, at: 0, duration: 0.24 }, { hz: 523, at: 0.32, duration: 0.24 }, { hz: 784, at: 0.68, duration: 0.30 }],
      } as const;
      patterns[kind].forEach(({ hz, at, duration }) => {
        const startAt = now + at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "waiter" ? "sine" : "triangle";
        osc.frequency.setValueAtTime(hz, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.34, startAt + 0.018);
        gain.gain.setValueAtTime(0.34, startAt + duration * 0.72);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + duration + 0.02);
      });

      if ("vibrate" in navigator) {
        navigator.vibrate([180, 90, 180]);
      }
    } catch {
      // Audio is optional; order processing must continue.
    }
  };

  const notifyOrder = (title: string, body: string, key: string, soundKind: "waiter" | "food" | "table" = "food") => {
    if (notifiedEvents.current.has(key)) return;

    notifiedEvents.current.add(key);

    if (notifiedEvents.current.size > 500) {
      const first = notifiedEvents.current.values().next().value;
      if (first) notifiedEvents.current.delete(first);
    }

    setAlertCount((count) => count + 1);

    if (sound) beep(soundKind);

    if (
      desktopAlerts &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(title, { body, tag: key });
      } catch {
        // Browser notification failure should not interrupt operations.
      }
    }
  };

  const enableSound = async () => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as any).webkitAudioContext;

      if (!Ctx) {
        setMsg("This browser does not support sound alerts.");
        return;
      }

      audio.current = new Ctx();
      await audio.current.resume();
      setSound(true);
      beep();
      setMsg("Sound alerts enabled.");
    } catch {
      setMsg("Please allow audio in your browser and try again.");
    }
  };

  const enableDesktopAlerts = async () => {
    if (!("Notification" in window)) {
      setMsg("Desktop notifications are not supported in this browser.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setDesktopAlerts(permission === "granted");

      setMsg(
        permission === "granted"
          ? "Desktop notifications enabled."
          : "Please allow notifications in browser site settings."
      );
    } catch {
      setMsg("Could not enable desktop notifications.");
    }
  };

  const load = async (token?: string, currentRole = role) => {
    if (requestInFlight.current) return;

    requestInFlight.current = true;

    try {
      const { data } = await supabase.auth.getSession();
      const access = token || data.session?.access_token;

      if (!access) return;

      const response = await fetch("/api/features/orders", {
        headers: { Authorization: `Bearer ${access}` },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        setMsg(result.error || "Orders could not load.");
        return;
      }

      const freshOrders = (result.orders || []) as Order[];
      const nextSnapshot = new Map<string, string>();

      for (const order of freshOrders) {
        const state =
          `${order.payment_status}|${order.status}|${order.payment_method}`;

        nextSnapshot.set(order.id, state);

        const previous = orderSnapshot.current?.get(order.id);

        if (orderSnapshot.current && previous !== state) {
          const isNewOrder = previous === undefined;
          const key = `${order.id}:${state}`;

          const relevant =
            ((currentRole === "owner" || currentRole === "manager") &&
              (isNewOrder ||
                order.status === "new" ||
                order.payment_status === "paid" ||
                order.status === "ready")) ||
            (currentRole === "kitchen" &&
              order.payment_status === "paid" &&
              order.status === "new") ||
            (currentRole === "cashier" &&
              order.payment_method === "cash" &&
              (isNewOrder ||
                order.payment_status === "pending" ||
                order.payment_status === "paid")) ||
            (currentRole === "waiter" && order.status === "ready");

          if (relevant) {
            notifyOrder(
              `Order update · #${order.id.slice(0, 8)}`,
              `Table ${order.table_number} · ${statusLabel(order.status)} · ${order.payment_status}`,
              key,
              isNewOrder ? "food" : "table"
            );
          }
        }
      }

      // First successful load is the silent baseline.
      orderSnapshot.current = nextSnapshot;
      setOrders(freshOrders);
      setLastSynced(new Date().toLocaleTimeString("en-IN"));

      if (currentRole === "owner" || currentRole === "manager") {
        const complaintResponse = await fetch("/api/features/complaints", {
          headers: { Authorization: `Bearer ${access}` },
          cache: "no-store",
        });

        const complaintResult = await complaintResponse.json();

        if (complaintResponse.ok) {
          setComplaints(complaintResult.complaints || []);
        }
      }
    } catch {
      setMsg("Connection interrupted. Automatic order sync will retry shortly.");
    } finally {
      requestInFlight.current = false;
    }
  };

  const loadMyActivity = async () => {
    if (!role || role === "owner") return;

    setActivityLoading(true);

    try {
      const { data } = await supabase.auth.getSession();

      if (!data.session) return;

      const response = await fetch(
        `/api/staff/my-activity?period=${activityPeriod}`,
        {
          headers: {
            Authorization: `Bearer ${data.session.access_token}`,
          },
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Work report unavailable.");
      }

      setMyActivity(result.activities || []);
      setActivityLabel(result.label || "");
    } catch (error: any) {
      setMsg(error.message || "Could not load your work report.");
    } finally {
      setActivityLoading(false);
    }
  };

  useEffect(() => {
    if (role && role !== "owner") void loadMyActivity();
  }, [role, activityPeriod]);

  useEffect(() => {
    let alive = true;
    let channels: any[] = [];

    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        location.href = "/login";
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.session.user.id)
        .single();

      if (!alive) return;

      if (
        !profile ||
        !["owner", "manager", "cashier", "kitchen", "waiter"].includes(profile.role)
      ) {
        setMsg("This account is not assigned an active staff role.");
        return;
      }

      const currentRole = profile.role;
      setRole(currentRole);

      if (!alive) return;

      await load(data.session.access_token, currentRole);
      if (!alive) return;

      const orderChannel = supabase
        .channel(`mr-orders-${data.session.user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "orders" },
          () => {
            void load(data.session!.access_token, currentRole);
          }
        )
        .subscribe();

      channels.push(orderChannel);

      if (["waiter", "owner", "manager", "cashier", "kitchen"].includes(currentRole)) {
        const waiterChannel = supabase
          .channel(`mr-waiter-calls-${data.session.user.id}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "restaurant_waiter_calls",
            },
            (payload: any) => {
              const call = payload.new || {};
              const message =
                `New ${call.request_type === "waiter" ? "Call Waiter" : "table service"} request · Table ${call.table_number}`;

              setWaiterAlert(message);

              notifyOrder(
                "New table service request",
                message,
                `waiter-call:${call.id || call.created_at || call.table_number}`,
                "waiter"
              );
            }
          )
          .subscribe();

        channels.push(waiterChannel);
      }

      if (currentRole === "kitchen") {
        const itemsChannel = supabase
          .channel(`mr-order-items-${data.session.user.id}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "order_items",
            },
            (payload: any) => {
              if (payload.new?.order_id) {
                void load(data.session!.access_token, currentRole);
              }
            }
          )
          .subscribe();

        channels.push(itemsChannel);
      }

      if (currentRole === "owner" || currentRole === "manager") {
        const complaintChannel = supabase
          .channel(`mr-complaints-${data.session.user.id}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "restaurant_complaints",
            },
            (payload: any) => {
              const complaint = payload.new || {};

              notifyOrder(
                "New customer complaint",
                `Order #${String(complaint.order_id || "").slice(0, 8)} · ${complaint.category || "Customer feedback"}`,
                `complaint:${complaint.id}`
              );

              void load(data.session!.access_token, currentRole);
            }
          )
          .subscribe();

        channels.push(complaintChannel);
      }
    });

    const recoveryTimer = window.setInterval(() => {
      if (role && document.visibilityState === "visible" && navigator.onLine) {
        void load(undefined, role);
      }
    }, 5000);

    const onVisible = () => {
      if (role && document.visibilityState === "visible") {
        void load(undefined, role);
      }
    };

    const onOnline = () => {
      if (role) void load(undefined, role);
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      alive = false;
      window.clearInterval(recoveryTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      channels.forEach((channel) => supabase.removeChannel(channel));
    };
  }, [sound, desktopAlerts, role]);

  useEffect(() => {
    return () => {
      audio.current?.close().catch(() => {});
    };
  }, []);

  const action = async (id: string, actionName: string) => {
    setBusy(id + actionName);
    setMsg("");

    try {
      const { data } = await supabase.auth.getSession();
      const access = data.session?.access_token;

      if (!access) {
        setMsg("Your session has expired. Please sign in again.");
        return;
      }

      const response = await fetch(`/api/features/orders/${id}/action`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${access}`,
        },
        body: JSON.stringify({
          action: actionName,
          eta_minutes: etaByOrder[id]
            ? Number(etaByOrder[id])
            : undefined,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMsg(result.error || "Action failed.");
        return;
      }

      setMsg("Order updated successfully.");
      await load(access);
    } catch {
      setMsg("Could not update order. Check your connection.");
    } finally {
      setBusy("");
    }
  };

  const updateComplaint = async (complaint: Complaint, status: string) => {
    setBusy(complaint.id);
    setMsg("");

    try {
      const { data } = await supabase.auth.getSession();
      const access = data.session?.access_token;

      if (!access) {
        setMsg("Your session has expired. Please sign in again.");
        return;
      }

      const response = await fetch(
        `/api/features/complaints/${complaint.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${access}`,
          },
          body: JSON.stringify({
            status,
            resolution_notes: complaint.resolution_notes || "",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setMsg(result.error || "Complaint update failed.");
        return;
      }

      setMsg("Complaint status updated.");
      await load(access);
    } catch {
      setMsg("Could not update complaint. Check your connection.");
    } finally {
      setBusy("");
    }
  };

  const count = (status: string) =>
    orders.filter((order) => order.status === status).length;

  const pendingComplaints = complaints.filter(
    (complaint) => complaint.status === "pending"
  ).length;

  const completed = count("delivered");

  const paidOrderValue = orders
    .filter((order) => order.payment_status === "paid")
    .reduce((sum, order) => sum + Number(order.total || 0), 0);

  // Compact owner analytics built from the live orders already loaded by this dashboard.
  const revenueTrend = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = date.toLocaleDateString("en-CA");
    const value = orders
      .filter((order) => order.payment_status === "paid" &&
        new Date(order.created_at).toLocaleDateString("en-CA") === key)
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    return { label: date.toLocaleDateString("en-IN", { weekday: "short" }), value };
  });
  const revenueMax = Math.max(1, ...revenueTrend.map((point) => point.value));
  const topDishes = Object.values(orders
    .filter((order) => order.payment_status === "paid")
    .flatMap((order) => order.order_items || [])
    .reduce<Record<string, { name: string; quantity: number }>>((acc, item) => {
      const name = item.menu_items?.name || "Menu item";
      acc[name] = acc[name] || { name, quantity: 0 };
      acc[name].quantity += Number(item.quantity || 0);
      return acc;
    }, {}))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 4);

  const stats = supervisor
    ? [
        { label: "Total Orders", value: orders.length, icon: "▤", tone: "orange" },
        {
          label: "New Orders",
          value: count("new") + count("awaiting_cash") + count("pending_payment"),
          icon: "✦",
          tone: "blue",
        },
        { label: "Preparing", value: count("preparing"), icon: "◷", tone: "purple" },
        { label: "Ready", value: count("ready"), icon: "✓", tone: "green" },
        { label: "Completed", value: completed, icon: "▣", tone: "green" },
        {
          label: "Pending Complaints",
          value: pendingComplaints,
          icon: "!",
          tone: "red",
        },
      ]
    : role === "cashier"
      ? [
          { label: "Cash Orders", value: orders.length, icon: "▤", tone: "orange" },
          {
            label: "Cash Due",
            value: orders.filter((order) => order.payment_status === "pending").length,
            icon: "◷",
            tone: "red",
          },
          {
            label: "Payment Received",
            value: orders.filter((order) => order.payment_status === "paid").length,
            icon: "✓",
            tone: "green",
          },
        ]
      : role === "kitchen"
        ? [
            { label: "Kitchen Queue", value: orders.length, icon: "▤", tone: "orange" },
            { label: "New Orders", value: count("new"), icon: "✦", tone: "blue" },
            { label: "Preparing", value: count("preparing"), icon: "◷", tone: "purple" },
          ]
        : [
            { label: "Ready to Serve", value: count("ready"), icon: "✓", tone: "green" },
            { label: "Assigned Queue", value: orders.length, icon: "▤", tone: "orange" },
          ];

  const filteredOrders = orders
    .filter((order) => {
      const matchesFilter =
        filter === "all" ||
        order.status === filter ||
        (filter === "cash_due" &&
          order.payment_method === "cash" &&
          order.payment_status === "pending");

      const query = search.trim().toLowerCase();

      const matchesSearch =
        !query ||
        order.id.toLowerCase().includes(query) ||
        String(order.table_number).includes(query) ||
        (order.customer_name || "").toLowerCase().includes(query) ||
        (order.customer_mobile || "").includes(query);

      return matchesFilter && matchesSearch;
    })
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime()
    );

  if (!role) {
    return (
      <main className="ops-loading">
        <div className="loading-mark">MR</div>
        <h2>Preparing your workspace</h2>
        <p>{msg || "Connecting to live restaurant operations…"}</p>
        <style jsx>{`
          .ops-loading {
            min-height: 100vh;
            display: grid;
            place-content: center;
            text-align: center;
            background: #101114;
            color: #f5f5f5;
            font-family: Arial, sans-serif;
          }
          .loading-mark {
            width: 58px;
            height: 58px;
            margin: auto;
            display: grid;
            place-items: center;
            border-radius: 18px;
            background: #f97316;
            color: #111;
            font-weight: 900;
            font-size: 20px;
          }
          p { color: #9ca3af; }
  
        /* PREMIUM GLASS ORDER POSTERS */
        .orders-grid {
          gap: 20px;
          grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
        }

        .order-card {
          position: relative;
          overflow: hidden;
          padding: 22px;
          border-radius: 24px;
          border: 1px solid rgba(133, 145, 190, .22);
          background: linear-gradient(145deg, rgba(255,255,255,.94), rgba(239,243,255,.78));
          box-shadow: 0 16px 42px rgba(50,65,120,.10), inset 0 1px 0 rgba(255,255,255,.9);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          transition: transform .25s ease, box-shadow .25s ease, border-color .25s ease;
        }

        .order-card::before {
          content: "";
          position: absolute;
          inset: 0 0 auto;
          height: 4px;
          background: linear-gradient(90deg,#5288ff,#8b5cf6,#22c5c9);
        }

        .order-card:hover {
          transform: translateY(-5px);
          box-shadow: 0 22px 48px rgba(65,75,145,.17);
          border-color: rgba(112,125,230,.42);
        }

        .order-card-top {
          align-items: center;
          padding-bottom: 17px;
          border-bottom: 1px solid rgba(120,135,175,.16);
        }

        .order-id {
          display: inline-flex;
          padding: 7px 11px;
          border-radius: 9px;
          color: #6554d9;
          background: rgba(111,95,230,.10);
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .order-card h3 {
          margin-top: 11px;
          color: #202b49;
          font-size: 25px;
          font-weight: 900;
          letter-spacing: -.7px;
        }

        .status-pill {
          padding: 8px 12px;
          border-radius: 30px;
          font-size: 10px;
          font-weight: 900;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.7);
        }

        .customer-line {
          align-items: center;
          margin-top: 17px;
          font-size: 13px;
        }

        .customer-line b {
          color: #263454;
          font-size: 14px;
          font-weight: 850;
        }

        .customer-line span {
          color: #77829c;
          font-size: 11px;
        }

        .order-meta {
          gap: 9px;
          padding: 12px 0 15px;
          border-color: rgba(120,135,175,.18);
          font-size: 10px;
          font-weight: 700;
        }

        .order-meta span {
          padding: 6px 9px;
          border-radius: 8px;
          background: rgba(115,130,175,.08);
        }

        .paid-text { color: #078653 !important; }
        .pending-text { color: #bd790e !important; }

        .eta-warning, .eta-info, .success-note, .special-note {
          padding: 12px 14px;
          border-radius: 13px;
          font-size: 11px;
          font-weight: 750;
        }

        .items-list {
          margin-top: 15px;
          padding: 5px 13px;
          border-radius: 14px;
          background: rgba(115,130,175,.055);
        }

        .item-row, .order-total-row {
          padding: 10px 0;
          color: #65718c;
          font-size: 12px;
        }

        .item-row b {
          color: #293653;
          font-weight: 850;
        }

        .order-total-row {
          margin-top: 13px;
          padding: 16px 3px 5px;
          border-top: 1px dashed rgba(110,125,165,.35);
          color: #394765;
          font-size: 13px;
          font-weight: 800;
        }

        .order-total-row strong {
          color: #654fe0;
          font-size: 24px;
          font-weight: 950;
          letter-spacing: -.6px;
        }

        .order-actions {
          gap: 10px;
          margin-top: 17px;
        }

        .action-button {
          min-height: 44px;
          border-radius: 13px;
          font-size: 12px;
          font-weight: 850;
          transition: transform .2s ease, box-shadow .2s ease;
        }

        .action-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 18px rgba(75,90,160,.16);
        }

        .action-button.primary {
          background: linear-gradient(120deg,#477ff5,#7957e9);
          box-shadow: 0 7px 18px rgba(91,94,220,.20);
        }

        .action-button.success {
          border-radius: 13px;
        }

        @media(max-width:600px) {
          .orders-grid { grid-template-columns: minmax(0,1fr); }
          .order-card { padding: 17px; border-radius: 19px; }
          .order-card h3 { font-size: 22px; }
          .order-total-row strong { font-size: 21px; }
        }

        /* DARK GLASS THEME */
        :global(html[data-theme="dark"]) .order-card {
          background: linear-gradient(145deg,rgba(30,38,65,.96),rgba(17,23,43,.94));
          border-color: rgba(145,160,220,.20);
          box-shadow: 0 18px 45px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.06);
        }

        :global(html[data-theme="dark"]) .order-card h3,
        :global(html[data-theme="dark"]) .customer-line b,
        :global(html[data-theme="dark"]) .item-row b {
          color: #edf1ff;
        }

        :global(html[data-theme="dark"]) .customer-line span,
        :global(html[data-theme="dark"]) .order-meta,
        :global(html[data-theme="dark"]) .item-row,
        :global(html[data-theme="dark"]) .order-total-row {
          color: #aab5d2;
        }

        :global(html[data-theme="dark"]) .order-meta span,
        :global(html[data-theme="dark"]) .items-list {
          background: rgba(255,255,255,.055);
        }

        :global(html[data-theme="dark"]) .order-total-row {
          border-color: rgba(160,175,220,.2);
        }

        :global(html[data-theme="dark"]) .order-total-row strong {
          color: #b5a5ff;
        }

        :global(html[data-theme="dark"]) .order-id {
          color: #c3b7ff;
          background: rgba(139,115,255,.17);
        }
/* PREMIUM SIDEBAR REDESIGN */
.ops-sidebar {
  position: sticky;
  top: 0;
  align-self: flex-start;
  height: 100vh;
  min-height: 100vh;
  width: 278px;
  flex: 0 0 278px;
  padding: 28px 18px 20px;
  gap: 5px;
  background: rgba(255,255,255,.86);
  border-right: 1px solid rgba(124,139,185,.18);
  box-shadow: 14px 0 38px rgba(47,61,110,.07);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  z-index: 5;
}
.brand {
  display:flex;
  align-items:center;
  gap:12px;
  padding:4px 8px 26px;
  text-decoration:none;
}
.brand-mark {
  width:46px;
  height:46px;
  flex:0 0 46px;
  border-radius:15px;
  display:grid;
  place-items:center;
  background:linear-gradient(135deg,#397cf6,#8056e9);
  color:#fff;
  font-size:15px;
  font-weight:900;
  box-shadow:0 10px 22px rgba(87,103,225,.24);
}
.brand b {
  display:block;
  color:#1c2947;
  font-size:12px;
  font-weight:900;
  letter-spacing:1.1px;
}
.brand small {
  display:block;
  margin-top:5px;
  color:#8994ad;
  font-size:9px;
  font-weight:800;
  letter-spacing:1.45px;
}
.side-label {
  margin:0 0 7px;
  padding:10px 12px;
  color:#98a2b8;
  font-size:9px;
  font-weight:900;
  letter-spacing:1.7px;
}
.side-link {
  position:relative;
  display:flex;
  align-items:center;
  gap:12px;
  width:100%;
  min-height:46px;
  margin:2px 0;
  padding:9px 12px;
  border:1px solid transparent;
  border-radius:14px;
  background:transparent;
  color:#5c6882;
  text-align:left;
  text-decoration:none;
  font-size:12px;
  font-weight:750;
  line-height:1.35;
  cursor:pointer;
  transition:background .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease;
}
.side-link > .side-icon {
  width:34px;
  height:34px;
  flex:0 0 34px;
  display:grid;
  place-items:center;
  border-radius:11px;
  background:#f0f3fb;
  color:#7180a7;
  transition:all .2s ease;
}
.side-link > .side-link-text {
  flex:1;
  color:inherit;
  text-align:left;
  font-size:12px;
  font-weight:750;
}
.side-link:hover {
  background:rgba(231,238,255,.8);
  color:#425fce;
  transform:translateX(2px);
}
.side-link:hover > .side-icon {
  color:#536fe0;
  background:#e2eaff;
}
.side-link.active {
  color:#fff;
  background:linear-gradient(110deg,#477ff3,#7658e8);
  box-shadow:0 9px 22px rgba(86,103,225,.23);
}
.side-link.active > .side-icon {
  background:rgba(255,255,255,.18);
  color:#fff;
}
.side-link i {
  margin-left:auto;
  min-width:25px;
  padding:4px 7px;
  border-radius:20px;
  background:#e8edff;
  color:#5267ce;
  font-size:10px;
  font-style:normal;
  font-weight:900;
  text-align:center;
}
.side-link.active i {
  background:rgba(255,255,255,.2);
  color:#fff;
}
.side-link i.alert-count {
  background:#ffe7ed;
  color:#d9345e;
}
.sidebar-bottom {
  margin-top:auto;
  padding-top:16px;
  border-top:1px solid rgba(124,139,185,.18);
}
.profile-mini {
  display:flex;
  align-items:center;
  gap:11px;
  padding:8px 8px 18px;
}
.profile-mini .avatar {
  width:38px;
  height:38px;
  flex:0 0 38px;
  border-radius:13px;
  background:linear-gradient(135deg,#ffb86c,#ff7c9d);
  color:white;
  font-size:14px;
}
.profile-info {
  min-width:0;
  flex:1;
}
.profile-mini b {
  color:#273451;
  font-size:11px;
  font-weight:850;
}
.profile-mini small {
  color:#929bb0;
  font-size:10px;
}
.online-dot {
  width:8px;
  height:8px;
  flex:0 0 8px;
  border-radius:50%;
  background:#22c55e;
  box-shadow:0 0 0 4px rgba(34,197,94,.12);
}
.signout {
  color:#d64a68;
}
.signout > .side-icon {
  color:#d64a68;
  background:#fff0f3;
}
.signout:hover {
  color:#c52f52;
  background:#fff0f3;
}

/* DARK THEME */
:global(html[data-theme="dark"]) .ops-sidebar {
  background:rgba(15,22,42,.96);
  border-color:rgba(145,160,220,.16);
  box-shadow:14px 0 38px rgba(0,0,0,.22);
}
:global(html[data-theme="dark"]) .brand b {
  color:#f0f3ff;
}
:global(html[data-theme="dark"]) .brand small,
:global(html[data-theme="dark"]) .side-label {
  color:#8591b0;
}
:global(html[data-theme="dark"]) .side-link {
  color:#b0bbd5;
}
:global(html[data-theme="dark"]) .side-link > .side-icon {
  color:#a6b4d9;
  background:rgba(255,255,255,.07);
}
:global(html[data-theme="dark"]) .side-link:hover {
  background:rgba(100,120,190,.15);
  color:#fff;
}
:global(html[data-theme="dark"]) .side-link.active {
  color:#fff;
  background:linear-gradient(110deg,#477ff3,#7658e8);
}
:global(html[data-theme="dark"]) .profile-mini b {
  color:#eaf0ff;
}
:global(html[data-theme="dark"]) .profile-mini small {
  color:#91a0c1;
}
:global(html[data-theme="dark"]) .sidebar-bottom {
  border-color:rgba(145,160,220,.16);
}
:global(html[data-theme="dark"]) .side-link i {
  background:rgba(130,150,220,.18);
  color:#c9d3ff;
}

/* MOBILE RESPONSIVE */
@media(max-width:760px) {
  .ops-sidebar {
    position:relative;
    top:auto;
    width:100%;
    height:auto;
    min-height:0;
    padding:12px 14px;
    border-right:0;
    border-bottom:1px solid rgba(124,139,185,.18);
  }
  .brand {
    padding:2px 4px 12px;
  }
  .side-label,
  .sidebar-bottom {
    display:none;
  }
  .ops-sidebar > .side-link {
    display:inline-flex;
    width:auto;
    max-width:100%;
    min-height:40px;
    margin:3px 2px;
    padding:5px 8px;
    vertical-align:middle;
  }
  .ops-sidebar > .side-link .side-icon {
    width:29px;
    height:29px;
    flex-basis:29px;
  }
  .ops-sidebar > .side-link .side-link-text {
    flex:0 1 auto;
    white-space:nowrap;
    font-size:10px;
  }
}
@media(max-width:420px) {
  .ops-sidebar > .side-link {
    gap:6px;
    padding:4px 6px;
  }
  .ops-sidebar > .side-link .side-link-text {
    font-size:9px;
  }
}
      `}</style>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="ops-loading">
        <h2>Access denied</h2>
        <Link href="/">Return to customer website</Link>
      </main>
    );
  }

  return (
    <main className={`ops-shell ops-role-${role}`}>
      <aside className="ops-sidebar">
        <Link href="/operations" className="brand">
          <span className="brand-mark">MR</span>
          <span>
            <b>MY RESTAURANT</b>
            <small>OPERATIONS CENTER</small>
          </span>
        </Link>

        <div className="side-label">{owner ? "OWNER WORKSPACE" : manager ? "MANAGER WORKSPACE" : `${ROLE_LABELS[role] || "STAFF"} WORKSPACE`}</div>

        <a className="side-link active" href="#overview">
          <span className="side-icon"><LayoutDashboard size={19} /></span>
          <span className="side-link-text">Overview</span>
        </a>

        <a className="side-link" href={role === "kitchen" ? "/kitchen" : "#orders"}>
          <span className="side-icon"><ClipboardList size={19} /></span>
          <span className="side-link-text">{role === "cashier" ? "Cash Collection" : role === "kitchen" ? "Kitchen Queue" : role === "waiter" ? "Ready to Serve" : "Live Orders"}</span>
          <i>{orders.length}</i>
        </a>

        {supervisor && (
          <>
            <a className="side-link" href="#complaints">
              <span className="side-icon"><MessageSquareWarning size={19} /></span>
              <span className="side-link-text">Complaints</span>
              {pendingComplaints > 0 && <i className="alert-count">{pendingComplaints}</i>}
            </a>
            <Link className="side-link" href="/manager-reports">
              <span className="side-icon"><ChartNoAxesCombined size={19} /></span>
              <span className="side-link-text">Reports & Reviews</span>
            </Link>
            <Link className="side-link" href="/manager-control">
              <span className="side-icon"><Settings size={19} /></span>
              <span className="side-link-text">Restaurant Management</span>
            </Link>
          </>
        )}

        {owner && (
          <>
            <Link className="side-link" href="/staff-management">
              <span className="side-icon"><Users size={19} /></span>
              <span className="side-link-text">Staff & Permissions</span>
            </Link>
            <Link className="side-link" href="/workforce">
              <span className="side-icon"><CalendarClock size={19} /></span>
              <span className="side-link-text">Payroll & Shifts</span>
            </Link>
            <Link className="side-link" href="/attendance">
              <span className="side-icon"><ClipboardCheck size={19} /></span>
              <span className="side-link-text">Staff Attendance</span>
            </Link>
            <Link className="side-link" href="/activity-reports">
              <span className="side-icon"><Activity size={19} /></span>
              <span className="side-link-text">Daily Activity Reports</span>
            </Link>
            <Link className="side-link" href="/manager-settings">
              <span className="side-icon"><ReceiptText size={19} /></span>
              <span className="side-link-text">Receipt Settings</span>
            </Link>
            <Link className="side-link" href="/manager-growth">
              <span className="side-icon"><Sparkles size={19} /></span>
              <span className="side-link-text">Growth Studio</span>
            </Link>
            <Link className="side-link" href="/admin/website-content">
              <span className="side-icon"><Globe size={19} /></span>
              <span className="side-link-text">Homepage Content Studio</span>
            </Link>
            <Link className="side-link" href="/admin/photos">
              <span className="side-icon"><UtensilsCrossed size={19} /></span>
              <span className="side-link-text">Website Photo Gallery</span>
            </Link>
          </>
        )}

        {role !== "owner" && (
          <a className="side-link" href="#my-activity">
            <span className="side-icon"><Activity size={19} /></span>
            <span className="side-link-text">My Work Reports</span>
          </a>
        )}

        <div className="sidebar-bottom">
          <div className="profile-mini">
            <div className="avatar">{(ROLE_LABELS[role] || "S").slice(0, 1)}</div>
            <div className="profile-info">
              <b>{ROLE_LABELS[role] || role}</b>
              <small>Active session</small>
            </div>
            <span className="online-dot" />
          </div>

          <Link href="/" className="side-link">
            <span className="side-icon"><Globe size={18} /></span>
            <span className="side-link-text">Customer Website</span>
          </Link>

          <button
            className="side-link signout"
            onClick={async () => {
              await supabase.auth.signOut();
              location.href = "/login";
            }}
          >
            <span className="side-icon"><LogOut size={18} /></span>
            <span className="side-link-text">Sign out</span>
          </button>
        </div>
      </aside>

      <section className="ops-main">
        <header className="topbar">
          <div>
            <div className="breadcrumb">{(ROLE_LABELS[role] || "TEAM").toUpperCase()} / WORKSPACE</div>
            <h1>{heading}</h1>
            <p>{owner ? "Full restaurant control, team performance and business insights." : manager ? "Manage service operations, orders and daily restaurant performance." : role === "kitchen" ? "Prepare incoming tickets and keep every order moving." : role === "cashier" ? "Manage payment confirmation and counter collections." : role === "waiter" ? "Track ready orders and respond to guest service requests." : "Monitor your assigned restaurant workflow."}</p>
          </div>
          <div className="topbar-right">
  <ThemeToggle />
  <span className="live-pill"><span /> LIVE SYSTEM</span>
  <div className="sync-label">
    <small>LAST SYNC</small>
    <b>{lastSynced || "Connecting…"}</b>
  </div>
</div>
        </header>

        {msg && (
          <div className="message-bar">
            <span>{msg}</span>
            <button onClick={() => setMsg("")}>Dismiss ×</button>
          </div>
        )}

        <section className="alert-toolbar">
          <div className="alert-copy">
            <span className="alert-symbol">◉</span>
            <div>
              <b>Live notification center</b>
              <small>Realtime updates with 5-second recovery sync · {alertCount} new alerts</small>
            </div>
          </div>
          <div className="alert-actions">
            <button className={sound ? "tool-button enabled" : "tool-button"} onClick={enableSound}>
              {sound ? "✓ Sound enabled" : "♫ Enable sound"}
            </button>
            <button className={desktopAlerts ? "tool-button enabled" : "tool-button"} onClick={enableDesktopAlerts}>
              {desktopAlerts ? "✓ Desktop enabled" : "▣ Desktop alerts"}
            </button>
          </div>
        </section>

        {waiterAlert && (
          <div className="waiter-banner">
            <div>
              <b>ðŸ”” {waiterAlert}</b>
              <small>New table service request received.</small>
            </div>
            <div className="banner-actions">
              <Link href="/service-requests">Open request</Link>
              <button onClick={() => setWaiterAlert("")}>Dismiss</button>
            </div>
          </div>
        )}

        {supervisor && (
          <section className="quick-links">
            <Link href="/manager-control">
              <span>⚙</span><b>Restaurant Management</b><small>Menu, tables, QR and availability</small>
            </Link>
            <Link href="/manager-reports">
              <span>▥</span><b>Reports & Reviews</b><small>Sales, activity and customer ratings</small>
            </Link>
            {owner && (
              <Link href="/staff-management">
                <span>♙</span><b>Staff & Permissions</b><small>Manage team access and roles</small>
              </Link>
            )}
            {owner && (
              <Link href="/manager-growth">
                <span>✧</span><b>Growth Studio</b><small>Offers, coupons and homepage settings</small>
              </Link>
            )}
          </section>
        )}

        <section id="overview" className="section-block">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PERFORMANCE SNAPSHOT</span>
              <h2>Important Information</h2>
            </div>
            <span className="role-chip">{ROLE_LABELS[role] || role} VIEW</span>
          </div>

          <div className="stats-grid">
            {stats.map((stat) => (
              <article className="stat-card" key={stat.label}>
                <div className={`stat-icon ${stat.tone}`}>{stat.icon}</div>
                <div className="stat-label">{stat.label}</div>
                <strong>{stat.value}</strong>
              </article>
            ))}
            {supervisor && (
              <article className="stat-card revenue-card">
                <div className="stat-icon orange">₹</div>
                <div className="stat-label">Paid Order Value</div>
                <strong>{money(paidOrderValue)}</strong>
                <small>Based on currently loaded paid orders</small>
              </article>
            )}
          </div>
        </section>

        {supervisor && (
          <section className="owner-insights">
            <div className="insight-panel revenue-insight">
              <div className="insight-head">
                <div><span className="eyebrow">SALES PERFORMANCE</span><h2>Revenue overview</h2></div>
                <span className="insight-period">LAST 7 DAYS</span>
              </div>
              <div className="revenue-total">{money(paidOrderValue)} <small>paid orders loaded</small></div>
              <div className="revenue-bars" role="img" aria-label="Paid revenue for the last seven days">
                {revenueTrend.map((point) => (
                  <div className="revenue-bar-column" key={point.label}>
                    <span className="bar-value">{point.value ? money(point.value) : "—"}</span>
                    <div className="bar-track"><i style={{ height: `${Math.max(5, (point.value / revenueMax) * 100)}%` }} /></div>
                    <b>{point.label}</b>
                  </div>
                ))}
              </div>
              <p className="insight-footnote">Based on paid orders currently returned by the live order feed.</p>
            </div>
            <div className="insight-panel trending-insight">
              <div className="insight-head">
                <div><span className="eyebrow">CUSTOMER FAVOURITES</span><h2>Trending dishes</h2></div>
                <span className="trending-emoji">✦</span>
              </div>
              {topDishes.length ? topDishes.map((dish, index) => (
                <div className="trending-row" key={dish.name}>
                  <span className={`trending-rank rank-${index + 1}`}>{String(index + 1).padStart(2, "0")}</span>
                  <div><b>{dish.name}</b><small>Paid order item</small></div>
                  <strong>{dish.quantity} sold</strong>
                </div>
              )) : <p className="insight-empty">Your best-selling dishes will appear here as paid orders arrive.</p>}
            </div>
          </section>
        )}

        <section id="orders" className="section-block">
          <div className="section-heading order-heading">
            <div>
              <span className="eyebrow">REALTIME WORK QUEUE</span>
              <h2>
                {supervisor
                  ? "All Orders"
                  : role === "kitchen"
                    ? "Kitchen Queue"
                    : role === "cashier"
                      ? "Cash Collection"
                      : "Ready to Serve"}
              </h2>
              <p>Review order details and perform your assigned actions.</p>
            </div>
            <span className="order-total">{filteredOrders.length} ORDERS</span>
          </div>

          <div className="filter-bar">
            <input
              className="search-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order, table, customer or mobile…"
            />
            <select
              className="filter-select"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="preparing">Preparing</option>
              <option value="ready">Ready</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="cash_due">Cash due</option>
            </select>
          </div>

          <div className="orders-grid">
            {filteredOrders.map((order) => {
              const isBusy = busy.startsWith(order.id);
              const isLate =
                order.estimated_ready_at &&
                new Date(order.estimated_ready_at).getTime() < Date.now();

              return (
                <article className="order-card" key={order.id}>
                  <div className="order-card-top">
                    <div>
                      <span className="order-id">ORDER #{order.id.slice(0, 8)}</span>
                      <h3>Table {order.table_number}</h3>
                    </div>
                    <span className={`status-pill status-${order.status}`}>
                      {order.payment_method === "cash" && order.payment_status === "pending"
                        ? "CASH DUE"
                        : statusLabel(order.status)}
                    </span>
                  </div>

                  <div className="customer-line">
                    <b>{order.customer_name || "Customer"}</b>
                    <span>{order.customer_mobile || "Mobile not provided"}</span>
                  </div>

                  <div className="order-meta">
                    <span>{timeLabel(order.created_at)}</span>
                    <span>{String(order.payment_method || "").toUpperCase()}</span>
                    <span className={order.payment_status === "paid" ? "paid-text" : "pending-text"}>
                      {statusLabel(order.payment_status)}
                    </span>
                  </div>

                  {order.estimated_ready_at && order.status === "preparing" && (
                    <div className={isLate ? "eta-warning" : "eta-info"}>
                      {isLate
                        ? "⚠ Preparation is running late. Please check this order."
                        : `◷ Estimated ready: ${new Date(order.estimated_ready_at).toLocaleTimeString("en-IN")}`}
                    </div>
                  )}

                  {role === "cashier" &&
                    order.payment_method === "cash" &&
                    order.payment_status === "paid" && (
                      <div className="success-note">✓ Cash payment received</div>
                    )}

                  <div className="items-list">
                    {(order.order_items || []).map((item, index) => (
                      <div className="item-row" key={`${order.id}-${index}`}>
                        <span>{item.quantity} × {item.menu_items?.name || "Dish"}</span>
                        <b>{money(item.quantity * item.unit_price)}</b>
                      </div>
                    ))}
                  </div>

                  {order.special_instructions && (
                    <div className="special-note">
                      <b>Special instructions</b>
                      <p>{order.special_instructions}</p>
                    </div>
                  )}

                  <div className="order-total-row">
                    <span>Order total</span>
                    <strong>{money(order.total)}</strong>
                  </div>

                  <div className="order-actions">
                    {order.payment_method === "cash" &&
                      order.payment_status === "pending" &&
                      (role === "cashier" || owner) && (
                        <button
                          className="action-button primary"
                          disabled={!!busy}
                          onClick={() => action(order.id, "confirm_cash")}
                        >
                          {busy === order.id + "confirm_cash" ? "Updating…" : "Confirm cash collected"}
                        </button>
                      )}

                    {order.payment_status === "paid" &&
                      order.status === "new" &&
                      (role === "kitchen" || supervisor) && (
                        <>
                          <label className="eta-label">
                            Preparation time (minutes)
                            <input
                              type="number"
                              min="1"
                              max="240"
                              value={etaByOrder[order.id] ?? String(order.eta_minutes || 20)}
                              onChange={(event) =>
                                setEtaByOrder((old) => ({
                                  ...old,
                                  [order.id]: event.target.value,
                                }))
                              }
                            />
                          </label>
                          <button
                            className="action-button primary"
                            disabled={!!busy}
                            onClick={() => action(order.id, "accept")}
                          >
                            {busy === order.id + "accept" ? "Starting…" : "Accept & Start Preparing"}
                          </button>
                        </>
                      )}

                    {order.payment_status === "paid" &&
                      order.status === "preparing" &&
                      (role === "kitchen" || supervisor) && (
                        <button
                          className="action-button success"
                          disabled={!!busy}
                          onClick={() => action(order.id, "ready")}
                        >
                          {busy === order.id + "ready" ? "Updating…" : "✓ Mark Food Ready"}
                        </button>
                      )}

                    {order.status === "ready" &&
                      (role === "waiter" || supervisor) && (
                        <button
                          className="action-button success"
                          disabled={!!busy}
                          onClick={() => action(order.id, "delivered")}
                        >
                          {busy === order.id + "delivered" ? "Updating…" : "✓ Mark Delivered"}
                        </button>
                      )}

                    {supervisor &&
                      order.status !== "delivered" &&
                      order.status !== "cancelled" && (
                        <button
                          className="action-button danger-outline"
                          disabled={!!busy}
                          onClick={() => {
                            if (window.confirm("Are you sure you want to cancel this order?")) {
                              void action(order.id, "cancel");
                            }
                          }}
                        >
                          Cancel Order
                        </button>
                      )}
                  </div>
                </article>
              );
            })}

            {!filteredOrders.length && (
              <div className="empty-state">
                <span>▤</span>
                <h3>No orders found</h3>
                <p>There are no orders matching this filter right now.</p>
              </div>
            )}
          </div>
        </section>

        {role !== "owner" && (
          <section id="my-activity" className="section-block">
            <div className="section-heading">
              <div>
                <span className="eyebrow">PERSONAL PERFORMANCE</span>
                <h2>My Work Reports</h2>
                <p>{activityLabel || "Your own recorded work activity"}</p>
              </div>
              <div className="period-switch">
                <button
                  className={activityPeriod === "daily" ? "selected" : ""}
                  onClick={() => setActivityPeriod("daily")}
                >
                  Daily
                </button>
                <button
                  className={activityPeriod === "monthly" ? "selected" : ""}
                  onClick={() => setActivityPeriod("monthly")}
                >
                  Monthly
                </button>
              </div>
            </div>

            <div className="activity-summary">
              <div className="stat-card">
                <div className="stat-label">Total Actions</div>
                <strong>{activityLoading ? "…" : myActivity.length}</strong>
              </div>
              <div className="stat-card">
                <div className="stat-label">Order-related Actions</div>
                <strong>
                  {activityLoading
                    ? "…"
                    : myActivity.filter((activity) => !!activity.order_id).length}
                </strong>
              </div>
            </div>

            <div className="activity-panel">
              {activityLoading ? (
                <p className="muted-text">Loading your work history…</p>
              ) : myActivity.length ? (
                myActivity.map((activity) => (
                  <div className="activity-row" key={activity.id}>
                    <div className="activity-dot" />
                    <div className="activity-content">
                      <b>{activity.action.replaceAll("_", " ")}</b>
                      {activity.order_id && (
                        <small>Order #{activity.order_id.slice(0, 8)}</small>
                      )}
                      {activity.details?.previous_status && (
                        <small>
                          {activity.details.previous_status} →{" "}
                          {activity.details.new_status || activity.details.previous_status}
                        </small>
                      )}
                    </div>
                    <time>{timeLabel(activity.created_at)}</time>
                  </div>
                ))
              ) : (
                <p className="muted-text">
                  à¤‡à¤¸ à¤…à¤µà¤§à¤¿ à¤®à¥‡à¤‚ à¤†à¤ªà¤•à¥€ à¤•à¥‹à¤ˆ Activity à¤°à¤¿à¤•à¥‰à¤°à¥à¤¡ à¤¨à¤¹à¥€à¤‚ à¤¹à¥à¤ˆà¥¤
                </p>
              )}
            </div>
          </section>
        )}

        {supervisor && (
          <section id="complaints" className="section-block">
            <div className="section-heading">
              <div>
                <span className="eyebrow">CUSTOMER EXPERIENCE</span>
                <h2>Customer Complaints</h2>
                <p>Review issues and record resolution updates.</p>
              </div>
              <span className="role-chip">{pendingComplaints} PENDING</span>
            </div>

            <div className="orders-grid">
              {complaints.map((complaint) => (
                <article className="order-card complaint-card" key={complaint.id}>
                  <div className="order-card-top">
                    <div>
                      <span className="order-id">CUSTOMER COMPLAINT</span>
                      <h3>Order #{complaint.order_id.slice(0, 8)}</h3>
                    </div>
                    <span className={`status-pill status-${complaint.status}`}>
                      {statusLabel(complaint.status)}
                    </span>
                  </div>

                  <div className="customer-line">
                    <b>{complaint.customer_name}</b>
                    <span>{complaint.customer_mobile}</span>
                  </div>

                  <div className="complaint-category">{complaint.category}</div>
                  <p className="complaint-details">{complaint.details}</p>
                  <small className="complaint-date">Received {timeLabel(complaint.created_at)}</small>

                  <label className="notes-label">
                    Resolution Notes
                    <textarea
                      rows={3}
                      value={complaint.resolution_notes || ""}
                      onChange={(event) =>
                        setComplaints((old) =>
                          old.map((item) =>
                            item.id === complaint.id
                              ? { ...item, resolution_notes: event.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Write how this complaint was handled…"
                    />
                  </label>

                  <div className="complaint-actions">
                    <button
                      disabled={!!busy}
                      className="action-button neutral"
                      onClick={() => updateComplaint(complaint, "pending")}
                    >
                      Pending
                    </button>
                    <button
                      disabled={!!busy}
                      className="action-button primary"
                      onClick={() => updateComplaint(complaint, "in_progress")}
                    >
                      In Progress
                    </button>
                    <button
                      disabled={!!busy}
                      className="action-button success"
                      onClick={() => updateComplaint(complaint, "solved")}
                    >
                      Solved
                    </button>
                  </div>
                </article>
              ))}

              {!complaints.length && (
                <div className="empty-state">
                  <span>✓</span>
                  <h3>No customer complaints</h3>
                  <p>New customer complaints will appear here.</p>
                </div>
              )}
            </div>
          </section>
        )}

        <footer className="ops-footer">
          <span>MY RESTAURANT · OPERATIONS CENTER</span>
          <span>Live updates · Secure staff workspace</span>
        </footer>
      </section>

      <style jsx>{`
        :global(*) { box-sizing: border-box; }
        .ops-shell {
          min-height: 100vh;
          display: flex;
          background: #101114;
          color: #f4f4f5;
          font-family: Inter, ui-sans-serif, system-ui, Arial, sans-serif;
        }
        .ops-sidebar {
          width: 255px;
          flex: 0 0 255px;
          min-height: 100vh;
          padding: 25px 16px;
          display: flex;
          flex-direction: column;
          background: #17181c;
          border-right: 1px solid #292a30;
          position: sticky;
          top: 0;
          height: 100vh;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 5px 7px 30px;
          text-decoration: none;
          color: #fff;
        }
        .brand-mark {
          width: 43px;
          height: 43px;
          border-radius: 13px;
          display: grid;
          place-items: center;
          background: #f97316;
          color: #151515;
          font-weight: 950;
          letter-spacing: -1px;
        }
        .brand b, .brand small { display: block; }
        .brand b { font-size: 12px; letter-spacing: 1px; }
        .brand small { color: #85858e; font-size: 9px; letter-spacing: 1.4px; margin-top: 4px; }
        .side-label {
          color: #666873;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          padding: 12px 11px;
        }
        .side-link {
          min-height: 43px;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 12px;
          border-radius: 9px;
          color: #a8a8b1;
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          border: 0;
          background: transparent;
          cursor: pointer;
          width: 100%;
          text-align: left;
          margin-bottom: 4px;
        }
        .side-link > span { width: 18px; text-align: center; color: #f97316; font-size: 16px; }
        .side-link:hover, .side-link.active { background: #29221e; color: #fff; }
        .side-link i {
          margin-left: auto;
          font-size: 10px;
          font-style: normal;
          background: #303039;
          color: #ddd;
          border-radius: 20px;
          padding: 3px 7px;
        }
        .side-link i.alert-count { background: #7f1d1d; color: #fecaca; }
        .sidebar-bottom { margin-top: auto; border-top: 1px solid #2b2c32; padding-top: 16px; }
        .profile-mini { display: flex; align-items: center; gap: 10px; padding: 10px 7px 18px; }
        .avatar {
          width: 34px; height: 34px; border-radius: 50%;
          display: grid; place-items: center; background: #35251d; color: #fb923c; font-weight: 800;
        }
        .profile-mini b, .profile-mini small { display: block; }
        .profile-mini b { font-size: 12px; }
        .profile-mini small { color: #777985; font-size: 10px; margin-top: 3px; }
        .online-dot { width: 7px; height: 7px; background: #22c55e; border-radius: 50%; margin-left: auto; }
        .signout { color: #fca5a5; }
        .ops-main { min-width: 0; flex: 1; padding: 30px 36px 20px; max-width: 1700px; margin: 0 auto; width: 100%; }
        .topbar { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding-bottom: 25px; border-bottom: 1px solid #292a30; }
        .breadcrumb, .eyebrow { color: #f97316; font-size: 10px; font-weight: 850; letter-spacing: 1.5px; }
        .topbar h1 { margin: 8px 0 4px; font-size: clamp(25px, 3vw, 34px); letter-spacing: -1px; }
        .topbar p, .section-heading p { margin: 0; color: #898a94; font-size: 12px; }
        .topbar-right { display: flex; align-items: center; gap: 22px; }
        .live-pill { display: flex; align-items: center; gap: 7px; padding: 8px 11px; border-radius: 30px; background: #14271e; color: #86efac; font-size: 10px; font-weight: 800; letter-spacing: .8px; }
        .live-pill span { width: 7px; height: 7px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 10px #22c55e; }
        .sync-label small, .sync-label b { display: block; }
        .sync-label small { color: #737580; font-size: 9px; letter-spacing: 1px; }
        .sync-label b { font-size: 12px; margin-top: 4px; }
        .alert-toolbar {
          margin-top: 22px; padding: 15px 17px; border: 1px solid #343036;
          border-radius: 13px; background: linear-gradient(110deg, #211b18, #19191e);
          display: flex; align-items: center; justify-content: space-between; gap: 15px;
        }
        .alert-copy, .alert-actions { display: flex; align-items: center; gap: 12px; }
        .alert-symbol { color: #fb923c; font-size: 22px; }
        .alert-copy b, .alert-copy small { display: block; }
        .alert-copy b { font-size: 12px; }
        .alert-copy small { color: #96939a; font-size: 10px; margin-top: 4px; }
        .tool-button {
          padding: 9px 12px; border: 1px solid #414149; border-radius: 8px;
          background: #24252b; color: #d4d4d8; font-size: 11px; font-weight: 700; cursor: pointer;
        }
        .tool-button.enabled { border-color: #276b43; color: #86efac; background: #14271e; }
        .message-bar, .waiter-banner {
          margin-top: 14px; padding: 12px 15px; border-radius: 9px;
          background: #29221b; border: 1px solid #70421f; color: #fed7aa;
          display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 12px;
        }
        .message-bar button, .banner-actions button {
          background: transparent; border: 0; color: inherit; cursor: pointer; font-weight: 700;
        }
        .waiter-banner { background: #1d2430; border-color: #344b6b; color: #bfdbfe; }
        .waiter-banner b, .waiter-banner small { display: block; }
        .waiter-banner small { margin-top: 4px; color: #9ca3af; }
        .banner-actions { display: flex; gap: 14px; align-items: center; white-space: nowrap; }
        .banner-actions a { color: #fdba74; font-weight: 800; text-decoration: none; }
        .quick-links { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 20px; }
        .quick-links a {
          min-height: 105px; padding: 15px; border-radius: 11px; border: 1px solid #2e2f36;
          background: #191a1f; color: #f4f4f5; text-decoration: none; transition: .18s ease;
        }
        .quick-links a:hover { border-color: #a34b1b; transform: translateY(-2px); }
        .quick-links a > span { display: block; color: #fb923c; font-size: 20px; margin-bottom: 9px; }
        .quick-links b, .quick-links small { display: block; }
        .quick-links b { font-size: 12px; }
        .quick-links small { color: #858691; font-size: 10px; margin-top: 5px; }
        .section-block { margin-top: 32px; scroll-margin-top: 20px; }
        .section-heading { display: flex; justify-content: space-between; align-items: end; gap: 15px; margin-bottom: 16px; }
        .section-heading h2 { font-size: 20px; margin: 5px 0 5px; letter-spacing: -.4px; }
        .role-chip, .order-total { color: #fdba74; background: #302219; border: 1px solid #57331e; border-radius: 30px; padding: 7px 10px; font-size: 9px; font-weight: 850; letter-spacing: .8px; white-space: nowrap; }
        .stats-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
        .stat-card { padding: 17px; min-height: 112px; border: 1px solid #2d2e35; border-radius: 12px; background: #191a1f; }
        .stat-icon { width: 29px; height: 29px; display: grid; place-items: center; border-radius: 9px; font-weight: 900; margin-bottom: 11px; }
        .stat-icon.orange { color: #fdba74; background: #3a261a; }
        .stat-icon.blue { color: #93c5fd; background: #1d2c40; }
        .stat-icon.purple { color: #c4b5fd; background: #2c2440; }
        .stat-icon.green { color: #86efac; background: #1c3327; }
        .stat-icon.red { color: #fca5a5; background: #3c2022; }
        .stat-label { color: #999aa4; font-size: 11px; }
        .stat-card strong { display: block; font-size: 25px; margin-top: 4px; letter-spacing: -.7px; }
        .stat-card > small { display: block; color: #72737d; font-size: 9px; margin-top: 5px; }
        .revenue-card { border-color: #5b3821; background: linear-gradient(145deg, #251d18, #191a1f); }
        .filter-bar { display: flex; gap: 10px; margin-bottom: 14px; }
        .search-input, .filter-select {
          min-height: 42px; border: 1px solid #35363e; border-radius: 8px;
          background: #191a1f; color: #eee; padding: 0 13px; font-size: 12px; outline: none;
        }
        .search-input { flex: 1; min-width: 120px; }
        .filter-select { min-width: 155px; }
        .search-input:focus, .filter-select:focus, .eta-label input:focus, .notes-label textarea:focus { border-color: #f97316; }
        .orders-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; }
        .order-card { min-width: 0; padding: 17px; border: 1px solid #303139; border-radius: 12px; background: #191a1f; }
        .order-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
        .order-id { color: #fb923c; font-size: 9px; font-weight: 850; letter-spacing: 1.1px; }
        .order-card h3 { margin: 5px 0 0; font-size: 19px; }
        .status-pill { padding: 6px 9px; border-radius: 30px; font-size: 9px; font-weight: 850; letter-spacing: .5px; white-space: nowrap; background: #303039; color: #d4d4d8; }
        .status-new, .status-pending { color: #fdba74; background: #3a291c; }
        .status-preparing, .status-in_progress { color: #c4b5fd; background: #302641; }
        .status-ready { color: #93c5fd; background: #1d3045; }
        .status-delivered, .status-solved { color: #86efac; background: #1d3528; }
        .status-cancelled { color: #fca5a5; background: #3b2023; }
        .customer-line { display: flex; justify-content: space-between; gap: 10px; margin-top: 14px; font-size: 12px; }
        .customer-line span { color: #92939d; font-size: 10px; text-align: right; }
        .order-meta { display: flex; flex-wrap: wrap; gap: 8px; color: #81828d; font-size: 9px; margin-top: 8px; padding-bottom: 12px; border-bottom: 1px solid #303139; }
        .paid-text { color: #86efac; }
        .pending-text { color: #fdba74; }
        .eta-warning, .eta-info, .success-note, .special-note { padding: 9px 10px; border-radius: 7px; margin-top: 10px; font-size: 10px; }
        .eta-warning { background: #3b2023; color: #fca5a5; }
        .eta-info { background: #202b38; color: #bfdbfe; }
        .success-note { background: #1d3528; color: #86efac; }
        .items-list { margin-top: 10px; }
        .item-row, .order-total-row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; font-size: 11px; color: #c4c4cc; }
        .item-row b { color: #eee; }
        .special-note { background: #2a261e; color: #fcd9a5; }
        .special-note p { margin: 5px 0 0; color: #d6c6ac; }
        .order-total-row { margin-top: 6px; padding-top: 12px; border-top: 1px solid #303139; color: #fff; }
        .order-total-row strong { font-size: 17px; color: #fdba74; }
        .order-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 13px; }
        .action-button { min-height: 37px; border-radius: 7px; padding: 8px 11px; font-size: 11px; font-weight: 800; cursor: pointer; border: 1px solid transparent; }
        .action-button:disabled { opacity: .45; cursor: not-allowed; }
        .action-button.primary { color: #171717; background: #f97316; }
        .action-button.primary:hover { background: #fb923c; }
        .action-button.success { color: #bbf7d0; background: #173525; border-color: #285b3c; }
        .action-button.danger-outline { color: #fca5a5; background: transparent; border-color: #69343a; }
        .action-button.neutral { color: #ddd; background: #303039; }
        .eta-label { color: #a1a1aa; font-size: 10px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .eta-label input { width: 95px; height: 34px; padding: 0 8px; border: 1px solid #3b3c45; border-radius: 7px; background: #111216; color: #fff; }
        .empty-state { grid-column: 1 / -1; padding: 38px 15px; text-align: center; border: 1px dashed #41414a; border-radius: 12px; color: #a1a1aa; }
        .empty-state > span { font-size: 26px; color: #f97316; }
        .empty-state h3 { color: #eee; margin: 8px 0 4px; font-size: 15px; }
        .empty-state p { margin: 0; font-size: 11px; }
        .activity-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 13px; }
        .activity-panel { padding: 5px 16px; border: 1px solid #303139; border-radius: 11px; background: #191a1f; }
        .activity-row { display: flex; align-items: center; gap: 12px; padding: 13px 0; border-bottom: 1px solid #2b2c33; }
        .activity-row:last-child { border-bottom: 0; }
        .activity-dot { width: 8px; height: 8px; border-radius: 50%; background: #f97316; box-shadow: 0 0 9px #f9731655; flex: 0 0 auto; }
        .activity-content { flex: 1; min-width: 0; }
        .activity-content b, .activity-content small { display: block; text-transform: capitalize; }
        .activity-content b { font-size: 11px; }
        .activity-content small { color: #898a94; font-size: 10px; margin-top: 4px; }
        .activity-row time { color: #898a94; font-size: 9px; text-align: right; }
        .period-switch { display: flex; gap: 4px; padding: 4px; border-radius: 9px; background: #202127; }
        .period-switch button { border: 0; padding: 8px 13px; border-radius: 6px; background: transparent; color: #a1a1aa; font-size: 10px; font-weight: 800; cursor: pointer; }
        .period-switch button.selected { background: #f97316; color: #171717; }
        .muted-text { color: #92939d; font-size: 11px; padding: 12px 0; }
        .complaint-category { color: #fdba74; font-weight: 800; font-size: 12px; margin-top: 14px; }
        .complaint-details { color: #c4c4cc; font-size: 11px; line-height: 1.6; }
        .complaint-date { color: #777985; font-size: 9px; }
        .notes-label { display: block; margin-top: 13px; color: #a1a1aa; font-size: 10px; font-weight: 700; }
        .notes-label textarea { display: block; width: 100%; margin-top: 7px; padding: 10px; border: 1px solid #393a43; border-radius: 7px; background: #111216; color: #f4f4f5; font: inherit; font-size: 11px; resize: vertical; }
        .complaint-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
        .complaint-actions button { flex: 1; }
        .ops-footer { display: flex; justify-content: space-between; gap: 10px; padding: 24px 0 5px; margin-top: 35px; border-top: 1px solid #292a30; color: #696b75; font-size: 9px; letter-spacing: .7px; }
        @media (max-width: 1100px) {
          .ops-sidebar { width: 215px; flex-basis: 215px; }
          .ops-main { padding: 25px 22px; }
          .quick-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 760px) {
          .ops-shell { display: block; }
          .ops-sidebar { position: relative; width: 100%; height: auto; min-height: 0; padding: 12px 14px; border-right: 0; border-bottom: 1px solid #292a30; }
          .brand { padding: 2px 4px 10px; }
          .side-label, .sidebar-bottom { display: none; }
          .ops-sidebar > .side-link { display: inline-flex; width: auto; min-height: 35px; margin: 2px; padding: 7px 9px; font-size: 10px; }
          .ops-main { padding: 20px 14px; }
          .topbar { align-items: flex-start; flex-direction: column; }
          .topbar-right { width: 100%; justify-content: space-between; }
          .alert-toolbar { align-items: flex-start; flex-direction: column; }
          .alert-actions { width: 100%; flex-wrap: wrap; }
          .quick-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .orders-grid { grid-template-columns: 1fr; }
          .section-heading { align-items: flex-start; flex-direction: column; }
          .filter-bar { flex-direction: column; }
          .filter-select { min-height: 40px; }
          .order-heading { flex-direction: row; align-items: center; }
        }
        @media (max-width: 420px) {
          .quick-links { grid-template-columns: 1fr; }
          .stats-grid { gap: 8px; }
          .stat-card { padding: 12px; }
          .stat-card strong { font-size: 21px; }
          .customer-line { flex-direction: column; gap: 4px; }
          .customer-line span { text-align: left; }
          .activity-row { align-items: flex-start; }
          .activity-row time { max-width: 100px; }
          .ops-footer { flex-direction: column; }
        }
        /* Colorful, airy owner dashboard inspired by the supplied reference. */
        .ops-shell { background: linear-gradient(120deg,#eaf5ff 0%,#f4edff 48%,#fff0f6 100%); color:#17213c; }
        .ops-sidebar { background:rgba(255,255,255,.88); border-right:1px solid #e3e8f6; color:#17213c; box-shadow:8px 0 30px #6c79b20b; }
        .brand { color:#17213c; }
        .brand-mark { background:linear-gradient(135deg,#3987ff,#7b4dff); color:#fff; box-shadow:0 8px 18px #5577e544; }
        .brand small,.side-label { color:#8993aa; }
        .side-link { color:#56617b; }
        .side-link > span { color:#5878e8; }
        .side-link:hover,.side-link.active { background:linear-gradient(90deg,#e4f1ff,#f0eaff); color:#315fe0; }
        .side-link i { background:#e8edff; color:#4663ce; }
        .side-link i.alert-count { background:#ffe2e7; color:#d62d55; }
        .sidebar-bottom { border-color:#e5e9f4; }
        .avatar { background:linear-gradient(135deg,#ffb86c,#ff7c9d); color:white; }
        .profile-mini small { color:#8b94aa; }
        .ops-main { padding:30px 34px 24px; }
        .topbar { border-color:#e0e5f3; }
        .breadcrumb,.eyebrow { color:#6b63df; }
        .topbar h1 { color:#18213b; }
        .topbar p,.section-heading p { color:#7d879e; }
        .live-pill { background:#e2f8ed; color:#168451; }
        .sync-label small { color:#8a93a8; }.sync-label b { color:#283451; }
        .alert-toolbar { background:linear-gradient(110deg,#fff,#f1edff); border:1px solid #e2def9; box-shadow:0 8px 25px #6c70b20c; }
        .alert-symbol { color:#7458ed; }
        .alert-copy b { color:#263251; }.alert-copy small { color:#828ca3; }
        .tool-button { background:#fff; border:1px solid #e1e6f2; color:#53617e; }
        .tool-button.enabled { border-color:#a9e6c7; color:#168451; background:#e9fbf1; }
        .message-bar,.waiter-banner { background:#fff7e8; border-color:#ffe0a3; color:#9a5a0b; }
        .waiter-banner { background:#edf5ff; border-color:#c9ddff; color:#285ca8; }
        .quick-links a,.stat-card,.order-card,.activity-panel { background:rgba(255,255,255,.92); color:#202b48; border:1px solid #e5e9f4; box-shadow:0 8px 24px #6175b20c; }
        .quick-links a:hover { border-color:#9daaff; box-shadow:0 12px 26px #6479d51b; }
        .quick-links a > span { color:#6d65e8; }
        .quick-links small { color:#8791a8; }
        .section-heading h2 { color:#1b2744; }
        .role-chip,.order-total { color:#6259d7; background:#efedff; border:1px solid #ddd9ff; }
        .stat-card { position:relative; overflow:hidden; min-height:128px; border-radius:16px; transition:transform .2s,box-shadow .2s; }
        .stat-card:hover { transform:translateY(-3px); box-shadow:0 14px 28px #687ac51c; }
        .stat-icon { width:38px;height:38px;border-radius:12px;margin-bottom:10px;font-size:17px; }
        .stat-icon.orange { color:#f07832;background:#fff0e5; }.stat-icon.blue { color:#3986ef;background:#e8f3ff; }
        .stat-icon.purple { color:#8554e8;background:#f1eaff; }.stat-icon.green { color:#16a36a;background:#e4f9ee; }
        .stat-icon.red { color:#e14d69;background:#ffebef; }
        .stat-label { color:#7d879f; }.stat-card strong { color:#202b48; }
        .revenue-card { background:linear-gradient(135deg,#fff5e9,#fff)!important; border-color:#ffe0c6!important; }
        .filter-bar { background:rgba(255,255,255,.75); border:1px solid #e3e8f4; border-radius:13px; padding:10px; }
        .search-input,.filter-select { background:#fff; color:#293653; border-color:#e0e6f1; }
        .search-input::placeholder { color:#9ba4b7; }
        .order-card { border-radius:15px; transition:transform .18s,box-shadow .18s; }
        .order-card:hover { transform:translateY(-2px); box-shadow:0 12px 26px #6479d51b; }
        .order-id { color:#7164df; }.order-card h3 { color:#1d2947; }
        .status-new,.status-pending { color:#a66a00;background:#fff3c9; }
        .status-preparing,.status-in_progress { color:#6745c7;background:#eee8ff; }
        .status-ready { color:#1877bd;background:#e3f3ff; }
        .status-delivered,.status-solved { color:#168451;background:#e2f8ed; }
        .status-cancelled { color:#c63c57;background:#ffe8ed; }
        .customer-line span,.order-meta { color:#8b95aa; }
        .order-meta { border-color:#edf0f6; }
        .paid-text { color:#15945d; }.pending-text { color:#d28a13; }
        .eta-warning { background:#fff0f0;color:#c13d4d; }.eta-info { background:#edf5ff;color:#3974b8; }
        .success-note { background:#e6f8ee;color:#168451; }
        .item-row,.order-total-row { color:#68748e; }.item-row b { color:#293653; }
        .special-note { background:#fff6e8;color:#99600e; }.special-note p { color:#876a3d; }
        .order-total-row { border-color:#edf0f6;color:#25314f; }.order-total-row strong { color:#ef7437; }
        .action-button.primary { color:#fff;background:linear-gradient(135deg,#448bff,#7456ed); }
        .action-button.primary:hover { background:linear-gradient(135deg,#3479eb,#6245d8); }
        .action-button.success { color:#168451;background:#e5f8ee;border-color:#c8efd9; }
        .action-button.danger-outline { color:#c43e59;background:#fff;border-color:#ffd0d9; }
        .action-button.neutral { color:#53617e;background:#f1f4fa; }
        .eta-label,.notes-label { color:#73809a; }.eta-label input,.notes-label textarea { background:#fff;color:#263451;border-color:#e0e6f1; }
        .empty-state { border-color:#d9e0f0;color:#8791a8; }.empty-state h3 { color:#263451; }
        .activity-panel { border-radius:14px; }.activity-row { border-color:#edf0f6; }.activity-content b { color:#263451; }
        .activity-content small,.activity-row time { color:#8a94aa; }.period-switch { background:#f0f2fa; }
        .period-switch button { color:#6d7891; }.period-switch button.selected { background:#6c63e6;color:#fff; }
        .complaint-category { color:#c27a17; }.complaint-details { color:#65718b; }.complaint-date { color:#929bb0; }
        .notes-label textarea:focus,.eta-label input:focus { border-color:#7567e8; }
        .ops-footer { border-color:#e0e5f3;color:#929bb0; }
        .owner-insights { display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,1fr);gap:16px;margin-top:20px; }
        .insight-panel { min-width:0;padding:21px;border:1px solid #e4e8f4;border-radius:17px;background:rgba(255,255,255,.94);box-shadow:0 10px 28px #6678b20d; }
        .insight-head { display:flex;justify-content:space-between;align-items:center;gap:12px; }
        .insight-head h2 { margin:5px 0 0;font-size:19px;color:#202b48; }
        .insight-period { padding:7px 10px;border-radius:20px;background:#f0edff;color:#6b5dd8;font-size:9px;font-weight:850;letter-spacing:.7px; }
        .revenue-total { margin:18px 0 10px;font-size:26px;font-weight:900;color:#202b48; }
        .revenue-total small { font-size:10px;font-weight:600;color:#929bb0; }
        .revenue-bars { height:165px;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px;align-items:end;padding-top:12px; }
        .revenue-bar-column { height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;min-width:0; }
        .bar-value { min-height:12px;font-size:8px;color:#8791a8;white-space:nowrap; }
        .bar-track { height:112px;width:min(100%,34px);display:flex;align-items:end;background:#f1f2ff;border-radius:8px 8px 4px 4px;overflow:hidden; }
        .bar-track i { display:block;width:100%;min-height:5px;border-radius:8px 8px 4px 4px;background:linear-gradient(180deg,#8c71f3,#4a94f5);transition:height .3s ease; }
        .revenue-bar-column b { color:#7e89a2;font-size:10px; }
        .insight-footnote { margin:14px 0 0;color:#9aa3b5;font-size:9px;line-height:1.5; }
        .trending-emoji { width:34px;height:34px;display:grid;place-items:center;border-radius:11px;background:#fff1df;color:#ed8a25;font-size:19px; }
        .trending-row { display:flex;align-items:center;gap:11px;padding:14px 0;border-bottom:1px solid #eef0f6; }
        .trending-row:last-child { border-bottom:0; }
        .trending-rank { width:34px;height:34px;display:grid;place-items:center;border-radius:11px;background:#edf2ff;color:#5b71d5;font-size:11px;font-weight:900; }
        .rank-1 { background:#fff0d8;color:#d28a13; }.rank-2 { background:#f0eaff;color:#8057dc; }.rank-3 { background:#e4f7ee;color:#219766; }
        .trending-row div { flex:1;min-width:0; }.trending-row b,.trending-row small { display:block; }
        .trending-row b { color:#293653;font-size:12px; }.trending-row small { margin-top:4px;color:#929bb0;font-size:9px; }
        .trending-row strong { color:#6c63df;font-size:10px;white-space:nowrap; }
        .insight-empty { color:#8994aa;font-size:12px;line-height:1.6;padding:22px 0; }
        @media(max-width:900px) { .owner-insights { grid-template-columns:1fr; } }
        @media(max-width:760px) {
          .ops-shell { background:linear-gradient(135deg,#eef7ff,#f5efff); }
          .ops-sidebar { background:rgba(255,255,255,.96); }
          .ops-main { padding:20px 14px; }
          .topbar { border:0; }
          .alert-toolbar { border-radius:14px; }
        }

        /* PREMIUM GLASS ORDER POSTERS */
        .orders-grid {
          gap: 20px;
          grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
        }

        .order-card {
          position: relative;
          overflow: hidden;
          padding: 22px;
          border-radius: 24px;
          border: 1px solid rgba(133, 145, 190, .22);
          background: linear-gradient(145deg, rgba(255,255,255,.94), rgba(239,243,255,.78));
          box-shadow: 0 16px 42px rgba(50,65,120,.10), inset 0 1px 0 rgba(255,255,255,.9);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          transition: transform .25s ease, box-shadow .25s ease, border-color .25s ease;
        }

        .order-card::before {
          content: "";
          position: absolute;
          inset: 0 0 auto;
          height: 4px;
          background: linear-gradient(90deg,#5288ff,#8b5cf6,#22c5c9);
        }

        .order-card:hover {
          transform: translateY(-5px);
          box-shadow: 0 22px 48px rgba(65,75,145,.17);
          border-color: rgba(112,125,230,.42);
        }

        .order-card-top {
          align-items: center;
          padding-bottom: 17px;
          border-bottom: 1px solid rgba(120,135,175,.16);
        }

        .order-id {
          display: inline-flex;
          padding: 7px 11px;
          border-radius: 9px;
          color: #6554d9;
          background: rgba(111,95,230,.10);
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .order-card h3 {
          margin-top: 11px;
          color: #202b49;
          font-size: 25px;
          font-weight: 900;
          letter-spacing: -.7px;
        }

        .status-pill {
          padding: 8px 12px;
          border-radius: 30px;
          font-size: 10px;
          font-weight: 900;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.7);
        }

        .customer-line {
          align-items: center;
          margin-top: 17px;
          font-size: 13px;
        }

        .customer-line b {
          color: #263454;
          font-size: 14px;
          font-weight: 850;
        }

        .customer-line span {
          color: #77829c;
          font-size: 11px;
        }

        .order-meta {
          gap: 9px;
          padding: 12px 0 15px;
          border-color: rgba(120,135,175,.18);
          font-size: 10px;
          font-weight: 700;
        }

        .order-meta span {
          padding: 6px 9px;
          border-radius: 8px;
          background: rgba(115,130,175,.08);
        }

        .paid-text { color: #078653 !important; }
        .pending-text { color: #bd790e !important; }

        .eta-warning, .eta-info, .success-note, .special-note {
          padding: 12px 14px;
          border-radius: 13px;
          font-size: 11px;
          font-weight: 750;
        }

        .items-list {
          margin-top: 15px;
          padding: 5px 13px;
          border-radius: 14px;
          background: rgba(115,130,175,.055);
        }

        .item-row, .order-total-row {
          padding: 10px 0;
          color: #65718c;
          font-size: 12px;
        }

        .item-row b {
          color: #293653;
          font-weight: 850;
        }

        .order-total-row {
          margin-top: 13px;
          padding: 16px 3px 5px;
          border-top: 1px dashed rgba(110,125,165,.35);
          color: #394765;
          font-size: 13px;
          font-weight: 800;
        }

        .order-total-row strong {
          color: #654fe0;
          font-size: 24px;
          font-weight: 950;
          letter-spacing: -.6px;
        }

        .order-actions {
          gap: 10px;
          margin-top: 17px;
        }

        .action-button {
          min-height: 44px;
          border-radius: 13px;
          font-size: 12px;
          font-weight: 850;
          transition: transform .2s ease, box-shadow .2s ease;
        }

        .action-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 18px rgba(75,90,160,.16);
        }

        .action-button.primary {
          background: linear-gradient(120deg,#477ff5,#7957e9);
          box-shadow: 0 7px 18px rgba(91,94,220,.20);
        }

        .action-button.success {
          border-radius: 13px;
        }

        @media(max-width:600px) {
          .orders-grid { grid-template-columns: minmax(0,1fr); }
          .order-card { padding: 17px; border-radius: 19px; }
          .order-card h3 { font-size: 22px; }
          .order-total-row strong { font-size: 21px; }
        }

        /* DARK GLASS THEME */
        :global(html[data-theme="dark"]) .order-card {
          background: linear-gradient(145deg,rgba(30,38,65,.96),rgba(17,23,43,.94));
          border-color: rgba(145,160,220,.20);
          box-shadow: 0 18px 45px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.06);
        }

        :global(html[data-theme="dark"]) .order-card h3,
        :global(html[data-theme="dark"]) .customer-line b,
        :global(html[data-theme="dark"]) .item-row b {
          color: #edf1ff;
        }

        :global(html[data-theme="dark"]) .customer-line span,
        :global(html[data-theme="dark"]) .order-meta,
        :global(html[data-theme="dark"]) .item-row,
        :global(html[data-theme="dark"]) .order-total-row {
          color: #aab5d2;
        }

        :global(html[data-theme="dark"]) .order-meta span,
        :global(html[data-theme="dark"]) .items-list {
          background: rgba(255,255,255,.055);
        }

        :global(html[data-theme="dark"]) .order-total-row {
          border-color: rgba(160,175,220,.2);
        }

        :global(html[data-theme="dark"]) .order-total-row strong {
          color: #b5a5ff;
        }

        :global(html[data-theme="dark"]) .order-id {
          color: #c3b7ff;
          background: rgba(139,115,255,.17);
        }
/* PREMIUM SIDEBAR REDESIGN */
.ops-sidebar {
  position: sticky;
  top: 0;
  align-self: flex-start;
  height: 100vh;
  min-height: 100vh;
  width: 278px;
  flex: 0 0 278px;
  padding: 28px 18px 20px;
  gap: 5px;
  background: rgba(255,255,255,.86);
  border-right: 1px solid rgba(124,139,185,.18);
  box-shadow: 14px 0 38px rgba(47,61,110,.07);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  z-index: 5;
}
.brand {
  display:flex;
  align-items:center;
  gap:12px;
  padding:4px 8px 26px;
  text-decoration:none;
}
.brand-mark {
  width:46px;
  height:46px;
  flex:0 0 46px;
  border-radius:15px;
  display:grid;
  place-items:center;
  background:linear-gradient(135deg,#397cf6,#8056e9);
  color:#fff;
  font-size:15px;
  font-weight:900;
  box-shadow:0 10px 22px rgba(87,103,225,.24);
}
.brand b {
  display:block;
  color:#1c2947;
  font-size:12px;
  font-weight:900;
  letter-spacing:1.1px;
}
.brand small {
  display:block;
  margin-top:5px;
  color:#8994ad;
  font-size:9px;
  font-weight:800;
  letter-spacing:1.45px;
}
.side-label {
  margin:0 0 7px;
  padding:10px 12px;
  color:#98a2b8;
  font-size:9px;
  font-weight:900;
  letter-spacing:1.7px;
}
.side-link {
  position:relative;
  display:flex;
  align-items:center;
  gap:12px;
  width:100%;
  min-height:46px;
  margin:2px 0;
  padding:9px 12px;
  border:1px solid transparent;
  border-radius:14px;
  background:transparent;
  color:#5c6882;
  text-align:left;
  text-decoration:none;
  font-size:12px;
  font-weight:750;
  line-height:1.35;
  cursor:pointer;
  transition:background .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease;
}
.side-link > .side-icon {
  width:34px;
  height:34px;
  flex:0 0 34px;
  display:grid;
  place-items:center;
  border-radius:11px;
  background:#f0f3fb;
  color:#7180a7;
  transition:all .2s ease;
}
.side-link > .side-link-text {
  flex:1;
  color:inherit;
  text-align:left;
  font-size:12px;
  font-weight:750;
}
.side-link:hover {
  background:rgba(231,238,255,.8);
  color:#425fce;
  transform:translateX(2px);
}
.side-link:hover > .side-icon {
  color:#536fe0;
  background:#e2eaff;
}
.side-link.active {
  color:#fff;
  background:linear-gradient(110deg,#477ff3,#7658e8);
  box-shadow:0 9px 22px rgba(86,103,225,.23);
}
.side-link.active > .side-icon {
  background:rgba(255,255,255,.18);
  color:#fff;
}
.side-link i {
  margin-left:auto;
  min-width:25px;
  padding:4px 7px;
  border-radius:20px;
  background:#e8edff;
  color:#5267ce;
  font-size:10px;
  font-style:normal;
  font-weight:900;
  text-align:center;
}
.side-link.active i {
  background:rgba(255,255,255,.2);
  color:#fff;
}
.side-link i.alert-count {
  background:#ffe7ed;
  color:#d9345e;
}
.sidebar-bottom {
  margin-top:auto;
  padding-top:16px;
  border-top:1px solid rgba(124,139,185,.18);
}
.profile-mini {
  display:flex;
  align-items:center;
  gap:11px;
  padding:8px 8px 18px;
}
.profile-mini .avatar {
  width:38px;
  height:38px;
  flex:0 0 38px;
  border-radius:13px;
  background:linear-gradient(135deg,#ffb86c,#ff7c9d);
  color:white;
  font-size:14px;
}
.profile-info {
  min-width:0;
  flex:1;
}
.profile-mini b {
  color:#273451;
  font-size:11px;
  font-weight:850;
}
.profile-mini small {
  color:#929bb0;
  font-size:10px;
}
.online-dot {
  width:8px;
  height:8px;
  flex:0 0 8px;
  border-radius:50%;
  background:#22c55e;
  box-shadow:0 0 0 4px rgba(34,197,94,.12);
}
.signout {
  color:#d64a68;
}
.signout > .side-icon {
  color:#d64a68;
  background:#fff0f3;
}
.signout:hover {
  color:#c52f52;
  background:#fff0f3;
}

/* DARK THEME */
:global(html[data-theme="dark"]) .ops-sidebar {
  background:rgba(15,22,42,.96);
  border-color:rgba(145,160,220,.16);
  box-shadow:14px 0 38px rgba(0,0,0,.22);
}
:global(html[data-theme="dark"]) .brand b {
  color:#f0f3ff;
}
:global(html[data-theme="dark"]) .brand small,
:global(html[data-theme="dark"]) .side-label {
  color:#8591b0;
}
:global(html[data-theme="dark"]) .side-link {
  color:#b0bbd5;
}
:global(html[data-theme="dark"]) .side-link > .side-icon {
  color:#a6b4d9;
  background:rgba(255,255,255,.07);
}
:global(html[data-theme="dark"]) .side-link:hover {
  background:rgba(100,120,190,.15);
  color:#fff;
}
:global(html[data-theme="dark"]) .side-link.active {
  color:#fff;
  background:linear-gradient(110deg,#477ff3,#7658e8);
}
:global(html[data-theme="dark"]) .profile-mini b {
  color:#eaf0ff;
}
:global(html[data-theme="dark"]) .profile-mini small {
  color:#91a0c1;
}
:global(html[data-theme="dark"]) .sidebar-bottom {
  border-color:rgba(145,160,220,.16);
}
:global(html[data-theme="dark"]) .side-link i {
  background:rgba(130,150,220,.18);
  color:#c9d3ff;
}

/* MOBILE RESPONSIVE */
@media(max-width:760px) {
  .ops-sidebar {
    position:relative;
    top:auto;
    width:100%;
    height:auto;
    min-height:0;
    padding:12px 14px;
    border-right:0;
    border-bottom:1px solid rgba(124,139,185,.18);
  }
  .brand {
    padding:2px 4px 12px;
  }
  .side-label,
  .sidebar-bottom {
    display:none;
  }
  .ops-sidebar > .side-link {
    display:inline-flex;
    width:auto;
    max-width:100%;
    min-height:40px;
    margin:3px 2px;
    padding:5px 8px;
    vertical-align:middle;
  }
  .ops-sidebar > .side-link .side-icon {
    width:29px;
    height:29px;
    flex-basis:29px;
  }
  .ops-sidebar > .side-link .side-link-text {
    flex:0 1 auto;
    white-space:nowrap;
    font-size:10px;
  }
}
@media(max-width:420px) {
  .ops-sidebar > .side-link {
    gap:6px;
    padding:4px 6px;
  }
  .ops-sidebar > .side-link .side-link-text {
    font-size:9px;
  }
}
      `}</style>
    </main>
  );
}






