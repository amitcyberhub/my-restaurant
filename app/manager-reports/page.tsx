"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";

export default function ManagerReports() {
  const [token, setToken] = useState("");
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async (t = token, d = days) => {
    if (!t) return;

    setLoading(true);
    setMsg("");

    try {
      const response = await fetch(
        `/api/features/manager/reports?days=${d}`,
        {
          headers: {
            Authorization: `Bearer ${t}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMsg(data.error || "Could not load reports.");
        return;
      }

      setReport(data);
      setReviews(data.reviews || []);
    } catch {
      setMsg("Network error while loading reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;

      if (!data.session) {
        location.href = "/login";
        return;
      }

      const accessToken = data.session.access_token;
      setToken(accessToken);
      load(accessToken, days);
    });

    return () => {
      active = false;
    };
  }, []);

  const staffReports = report?.staff_activity || [];

  return (
    <main className="page">
      <Link href="/operations">
        ← Back to Operations
      </Link>

      <div className="page-head">
        <div>
          <span className="eyebrow">OWNER / MANAGER</span>
          <h1>Reports & Reviews</h1>
          <p className="muted">
            Business performance and individual staff activity.
          </p>
        </div>

        <select
          value={days}
          onChange={(e) => {
            const value = Number(e.target.value);
            setDays(value);
            load(token, value);
          }}
        >
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={365}>Last 365 days</option>
        </select>
      </div>

      {msg && <p className="error">{msg}</p>}

      {loading && <p className="muted">Loading reports...</p>}

      {report && (
        <>
          <div className="admin-grid">
            {[
              ["Orders", report.orders],
              ["Paid Orders", report.paid_orders],
              ["Revenue", `₹${report.revenue}`],
              ["Cash Collection", `₹${report.cash}`],
              ["Online Collection", `₹${report.online}`],
              ["Pending Payments", report.pending],
              ["Delivered", report.delivered],
            ].map(([key, value]) => (
              <div className="panel" key={String(key)}>
                <p className="muted">{key}</p>
                <h2>{value}</h2>
              </div>
            ))}
          </div>

          <div className="panel">
            <h2>Average Customer Ratings</h2>
            <p>
              Food Quality: {report.ratings.food_quality} / 5
            </p>
            <p>
              Food Taste: {report.ratings.food_taste} / 5
            </p>
            <p>
              Restaurant Service: {report.ratings.service} / 5
            </p>
            <p>
              Value for Money: {report.ratings.value} / 5
            </p>
          </div>

          <section className="panel">
            <div className="page-head">
              <div>
                <h2>Individual Staff Activity</h2>
                <p className="muted">
                  Each employee has a separate activity report.
                </p>
              </div>

              <span className="muted">
                {staffReports.length} Staff
              </span>
            </div>

            {staffReports.length === 0 && (
              <p className="muted">
                No staff records found.
              </p>
            )}

            <div className="admin-grid">
              {staffReports.map((staff: any) => (
                <article className="panel" key={staff.id}>
                  <h3>{staff.name}</h3>

                  <p className="muted">
                    Staff ID: {staff.id}
                  </p>

                  <p>
                    Staff Code: <b>{staff.staff_code}</b>
                  </p>

                  <p>
                    Role: <b>{staff.role}</b>
                  </p>

                  <p>
                    Account:{" "}
                    <b>
                      {staff.is_active === null
                        ? "Status unavailable"
                        : staff.is_active
                          ? "Active"
                          : "Inactive"}
                    </b>
                  </p>

                  <div className="admin-grid">
                    <div>
                      <p className="muted">Total Actions</p>
                      <h2>{staff.total_actions}</h2>
                    </div>

                    <div>
                      <p className="muted">Order Actions</p>
                      <h2>{staff.order_actions}</h2>
                    </div>
                  </div>

                  <h4>Action Summary</h4>

                  {Object.entries(
                    staff.action_counts || {}
                  ).map(([action, count]) => (
                    <p key={action}>
                      {action}: <b>{String(count)}</b>
                    </p>
                  ))}

                  <details>
                    <summary>
                      View Activity History (
                      {staff.activities?.length || 0})
                    </summary>

                    {(staff.activities || []).map(
                      (activity: any) => (
                        <article
                          className="cart-row"
                          key={activity.id}
                        >
                          <div>
                            <b>{activity.action}</b>

                            {activity.order_id && (
                              <p className="muted">
                                Order: {activity.order_id}
                              </p>
                            )}

                            {activity.details && (
                              <p className="muted">
                                {typeof activity.details === "string"
                                  ? activity.details
                                  : JSON.stringify(activity.details)}
                              </p>
                            )}
                          </div>

                          <small>
                            {new Date(
                              activity.created_at
                            ).toLocaleString("en-IN")}
                          </small>
                        </article>
                      )
                    )}

                    {!staff.activities?.length && (
                      <p className="muted">
                        No activity recorded in this period.
                      </p>
                    )}
                  </details>
                </article>
              ))}
            </div>
          </section>

          <div className="panel">
            <h2>Best-selling Items</h2>

            {(report.best_sellers || []).map(
              (item: any) => (
                <article
                  className="cart-row"
                  key={item.name}
                >
                  <b>{item.name}</b>
                  <span>
                    {item.quantity} sold · ₹
                    {Number(item.revenue).toFixed(2)}
                  </span>
                </article>
              )
            )}

            {!report.best_sellers?.length && (
              <p className="muted">
                No paid-item sales in this period.
              </p>
            )}
          </div>

          <div className="panel">
            <h2>Customer Reviews · Selected Period</h2>

            {reviews.map((review) => (
              <article
                className="cart-row"
                key={review.id}
              >
                <div>
                  <b>{review.customer_name}</b>

                  <p className="muted">
                    Food {review.food_quality}/5 ·
                    Taste {review.food_taste}/5 ·
                    Service {review.service_rating}/5 ·
                    Value {review.value_rating}/5
                  </p>

                  <p>{review.comment}</p>
                </div>

                <small>
                  {new Date(
                    review.created_at
                  ).toLocaleDateString("en-IN")}
                </small>
              </article>
            ))}

            {!reviews.length && (
              <p className="muted">No reviews yet.</p>
            )}
          </div>
        </>
      )}
    </main>
  );
}