"use client";

import { useEffect, useState } from "react";

const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN")}`;
const date = (v) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const field = "rounded-xl border border-white/10 bg-[#17111f] px-4 py-3 text-sm text-white outline-none";

export default function PaymentsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ payments: [], total: 0, totalPages: 0, revenue: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        const params = new URLSearchParams({ search, status, page: String(page) });
        const res = await fetch(`/api/admin/payments?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message);
        setData(json);
        setLoading(false);
      } catch (err) {
        if (err.name === "AbortError") return;
        setError(err.message || "Failed to load payments.");
        setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, status, page]);

  return (
    <div className="space-y-5 font-sans text-white">
      <div>
        <h1 className="text-2xl font-bold">Payments</h1>
        <p className="mt-1 text-sm text-white/40">
          {data.total} payments · {money(data.revenue)} successful
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search name, email, phone, product or txn ID..."
          className={`${field} flex-1`}
        />
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className={field}
        >
          <option value="all">All status</option>
          <option value="success">Success</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead className="text-xs uppercase text-white/40">
            <tr>
              {["Transaction", "Customer", "Amount", "Status", "Member", "Membership"].map((h) => (
                <th key={h} className="px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading || !data.payments.length ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-white/40">
                  {loading ? "Loading..." : "No payments found."}
                </td>
              </tr>
            ) : (
              data.payments.map((p) => (
                <tr key={p._id} className="border-t border-white/5 align-top">
                  <td className="px-4 py-3">
                    <p>{p.productName || "—"}</p>
                    <p className="text-xs text-white/40">{p.txnId}</p>
                    <p className="text-xs text-white/40">{date(p.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{[p.customer?.firstName, p.customer?.lastName].filter(Boolean).join(" ") || "—"}</p>
                    <p className="text-xs text-white/40">{p.customer?.email}</p>
                    <p className="text-xs text-white/40">{p.customer?.phone}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{money(p.amount)}</p>
                    <p className="text-xs text-white/40">{p.paymentMode || p.gateway}</p>
                  </td>
                  <td className={`px-4 py-3 capitalize ${p.status === "success" ? "text-[#b9d63b]" : "text-amber-300"}`}>
                    {p.status}
                  </td>
                  <td className="px-4 py-3">
                    {p.member ? (
                      <>
                        <a href={`/dashboard/users/${p.member._id}`} className="underline">
                          {p.member.name || "Unnamed"}
                        </a>
                        <p className="text-xs text-white/40">{p.member.mobile}</p>
                        <p className="text-xs text-white/40">Matched by {p.member.matchedBy}</p>
                      </>
                    ) : (
                      <span className="text-white/40">Not a member</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.membership ? (
                      <>
                        <p>{String(p.membership.plan || "").replaceAll("_", " ")}</p>
                        <p className="text-xs text-white/40">
                          {p.membership.status} · till {date(p.membership.endDate)}
                        </p>
                        <p className="text-xs text-white/40">{p.membership.clubName}</p>
                      </>
                    ) : (
                      <span className="text-white/40">No membership</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-white/40">Page {page} of {data.totalPages || 1}</span>
        <div className="flex gap-2">
          <button onClick={() => setPage(page - 1)} disabled={page <= 1} className={`${field} disabled:opacity-30`}>
            Previous
          </button>
          <button onClick={() => setPage(page + 1)} disabled={page >= data.totalPages} className={`${field} disabled:opacity-30`}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}