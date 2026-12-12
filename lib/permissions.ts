
export const STAFF_ROLES = [
  "manager",
  "waiter",
  "kitchen",
  "cashier",
  "admin"
] as const;

export const ALL_ROLES = ["owner", ...STAFF_ROLES] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];
export type Role = (typeof ALL_ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  waiter: "Waiter",
  kitchen: "Kitchen Staff",
  cashier: "Cashier",
};

export function isStaffRole(v: unknown): v is StaffRole {
  return typeof v === "string" &&
    (STAFF_ROLES as readonly string[]).includes(v);
}

export type OrderAction =
  | "confirm_cash_paid"
  | "preparing"
  | "ready"
  | "delivered"
  | "cancelled"
  | "mark_refunded";

export const ORDER_ACTIONS: readonly OrderAction[] = [
  "confirm_cash_paid",
  "preparing",
  "ready",
  "delivered",
  "cancelled",
  "mark_refunded"
];

const ACTION_ROLES: Record<OrderAction, readonly Role[]> = {
  confirm_cash_paid: ["owner", "admin", "manager", "cashier"],
  preparing: ["owner", "admin", "manager", "kitchen"],
  ready: ["owner", "admin", "manager", "kitchen"],
  delivered: ["owner", "admin", "manager", "waiter"],
  cancelled: ["owner", "admin", "manager", "cashier"],
  mark_refunded: ["owner", "admin", "manager"],
};

export const REQUIRED_FROM_STATUS: Partial<Record<OrderAction, readonly string[]>> = {
  confirm_cash_paid: ["awaiting_cash"],
  preparing: ["new"],
  ready: ["preparing"],
  delivered: ["ready"],
};

type OrderLike = {
  status: string;
  payment_status: string;
  payment_method?: string | null;
};

export type Check = {
  ok: boolean;
  reason?: string;
  code?: "forbidden" | "state";
};

export function canPerform(
  role: string,
  action: OrderAction,
  order: OrderLike
): Check {
  const roles = ACTION_ROLES[action];

  if (!roles || !roles.includes(role as Role)) {
    return {
      ok: false,
      code: "forbidden",
      reason: "Your role cannot perform this action."
    };
  }

  if (action === "confirm_cash_paid") {
    if (order.payment_method !== "cash") {
      return { ok: false, code: "state", reason: "This is not a cash order." };
    }

    if (
      order.payment_status !== "pending" ||
      order.status !== "awaiting_cash"
    ) {
      return { ok: false, code: "state", reason: "This order is not waiting for cash." };
    }

    return { ok: true };
  }

  if (action === "cancelled") {
    if (order.status === "cancelled" || order.status === "delivered") {
      return {
        ok: false,
        code: "state",
        reason: `A ${order.status} order cannot be cancelled.`
      };
    }

    if (
      order.payment_status === "paid" &&
      !["owner", "admin", "manager"].includes(role)
    ) {
      return {
        ok: false,
        code: "forbidden",
        reason: "Only owner, admin or manager can cancel a paid order."
      };
    }

    return { ok: true };
  }

  if (action === "mark_refunded") {
    if (order.payment_status !== "paid") {
      return {
        ok: false,
        code: "state",
        reason: "Only paid orders can be marked refunded."
      };
    }

    return { ok: true };
  }

  if (order.payment_status !== "paid") {
    return {
      ok: false,
      code: "state",
      reason: "Payment must be confirmed first."
    };
  }

  const from = REQUIRED_FROM_STATUS[action];

  if (from && !from.includes(order.status)) {
    return {
      ok: false,
      code: "state",
      reason: `Order is "${order.status}", so it cannot be moved to "${action}".`
    };
  }

  return { ok: true };
}
