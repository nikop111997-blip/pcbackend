"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Users,
  UserCheck,
  UserX,
  ChevronLeft,
  ChevronRight,
  Eye,
  CreditCard,
  X,
  ShieldCheck,
  UserCog,
  Check,
} from "lucide-react";
const ROLE_OPTIONS = [
  {
    value: "USER",
    title: "Member",
    description: "Standard Purple Club member access.",
  },
  {
    value: "COACH",
    title: "Coach",
    description: "Coach-level access and responsibilities.",
  },
  {
    value: "CHARTER_COACH",
    title: "Charter Coach",
    description: "Charter Coach role for eligible members.",
  },
  {
    value: "SUPERCOACH",
    title: "Super Coach",
    description: "Super Coach role with additional responsibilities.",
  },
];
function formatRole(role) {
  return (role || "USER").replaceAll("_", " ");
}
export default function UsersClient() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  // Membership popup state
  const [membershipModal, setMembershipModal] = useState(false);
  const [membershipPlan, setMembershipPlan] = useState("PURPLE_MEMBERSHIP");
  const [charterClubs, setCharterClubs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState("");
  const [clubSearch, setClubSearch] = useState("");
  const [loadingCharterClubs, setLoadingCharterClubs] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [creatingMembership, setCreatingMembership] = useState(false);
  const [membershipError, setMembershipError] = useState("");
  const [membershipSuccess, setMembershipSuccess] = useState("");
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [purpleMembershipInfo, setPurpleMembershipInfo] = useState({
    isFirstMembership: true,
    amount: 1499,
    previousMembershipCount: 0,
  });
  // Role popup state
  const [roleModal, setRoleModal] = useState(false);
  const [roleUser, setRoleUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState("USER");
  const [savingRole, setSavingRole] = useState(false);
  const [roleError, setRoleError] = useState("");
  const [roleSuccess, setRoleSuccess] = useState("");
  // Fetch users
  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        search: search.trim(),
        status,
        page: String(page),
        limit: "20",
      });
      const response = await fetch(
        `/api/admin/users?${params.toString()}`,
        {
          cache: "no-store",
          credentials: "include",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to fetch users.");
      }
      setUsers(data.users || []);
      setPagination(
        data.pagination || {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        }
      );
    } catch (error) {
      console.error("FETCH USERS ERROR:", error);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      fetchUsers();
    }, search ? 350 : 0);
    return () => window.clearTimeout(timeout);
  }, [fetchUsers, search]);
  // Open membership popup
async function openMembershipModal(user) {
    setSelectedUser(user);
    setMembershipPlan("PURPLE_MEMBERSHIP");
    setSelectedClubId("");
    setClubSearch("");
    setCharterClubs([]);
    setMembershipError("");
    setMembershipSuccess("");
    setPurpleMembershipInfo({
      isFirstMembership: true,
      amount: 1499,
      previousMembershipCount: 0,
    });
    setMembershipModal(true);
    try {
      setLoadingCharterClubs(true);
      const params = new URLSearchParams({
        status: "all",
        page: "1",
        limit: "1",
        memberId: String(user._id),
      });
      const response = await fetch(
        `/api/admin/memberships?${params.toString()}`,
        { cache: "no-store", credentials: "include" }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to load membership information.");
      }
      setCharterClubs(data.charterClubs || []);
      if (data.purpleMembershipInfo) {
        setPurpleMembershipInfo(data.purpleMembershipInfo);
      }
    } catch (error) {
      setMembershipError(error.message || "Unable to load membership information.");
    } finally {
      setLoadingCharterClubs(false);
    }
  }
  // Close membership popup
  function closeMembershipModal() {
    if (creatingMembership) return;
    setMembershipModal(false);
    setSelectedUser(null);
    setMembershipError("");
    setMembershipSuccess("");
  }
  async function createMembership() {
    if (!selectedUser?._id) {
      setMembershipError("Member information is missing.");
      return;
    }
    const isCharter = membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH";
    if (isCharter && !selectedClubId) {
      setMembershipError("Please select a club.");
      return;
    }
    const selectedClub = charterClubs.find(
      (club) => String(club._id) === String(selectedClubId)
    );
    if (
      isCharter &&
      (!selectedClub ||
        selectedClub.isAvailable !== true ||
        selectedClub.isCharterMembershipAvailable !== true ||
        Number(selectedClub.slotsRemaining ?? 0) <= 0)
    ) {
      setMembershipError(
        "Charter Membership is unavailable for this club. Refresh and select another club."
      );
      return;
    }
    try {
      setCreatingMembership(true);
      setMembershipError("");
      setMembershipSuccess("");
      const response = await fetch("/api/admin/memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          memberId: selectedUser._id,
          plan: membershipPlan,
          ...(isCharter ? { clubId: selectedClubId } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to create membership.");
      }
      setMembershipSuccess(
        data.message ||
          (isCharter
            ? "Charter Membership activated successfully."
            : `Purple Membership activated for ₹${(
                data.membership?.amount ?? purpleMembershipInfo.amount
              ).toLocaleString("en-IN")}.`)
      );
      const params = new URLSearchParams({
        status: "all",
        page: "1",
        limit: "1",
        memberId: String(selectedUser._id),
      });
      const clubsResponse = await fetch(
        `/api/admin/memberships?${params.toString()}`,
        { cache: "no-store", credentials: "include" }
      );
      if (clubsResponse.ok) {
        const clubsData = await clubsResponse.json();
        setCharterClubs(clubsData.charterClubs || []);
        if (clubsData.purpleMembershipInfo) {
          setPurpleMembershipInfo(clubsData.purpleMembershipInfo);
        }
      }
      await fetchUsers();
      window.setTimeout(() => {
        setMembershipModal(false);
        setSelectedUser(null);
        setMembershipSuccess("");
      }, 2000);
    } catch (error) {
      console.error("CREATE MEMBERSHIP ERROR:", error);
      setMembershipError(error.message || "Something went wrong. Please try again.");
    } finally {
      setCreatingMembership(false);
    }
  }
  // Verify a submitted payment for newer registrations. Legacy accounts without
  // payment fields continue to work and do not show this action.
  async function verifyPayment(user) {
    if (!user?._id || !user?.paymentReference) {
      setPaymentError("A payment reference is not available for this member.");
      return;
    }
    if (!window.confirm(`Verify payment reference "${user.paymentReference}" for ${user.name || "this member"}?`)) return;
    try {
      setVerifyingPayment(true);
      setPaymentError("");
      setPaymentMessage("");
      const response = await fetch(`/api/admin/users/${user._id}/verify-payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "verify" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to verify payment.");
      const updatedUser = {
        ...(data.user || {}),
        paymentStatus: data.user?.paymentStatus || "VERIFIED",
        registrationStatus: data.user?.registrationStatus || "ACTIVE",
        isActive: data.user?.isActive ?? true,
      };
      setUsers((previous) => previous.map((item) =>
        String(item._id) === String(user._id) ? { ...item, ...updatedUser } : item
      ));
      setSelectedUser((previous) =>
        previous && String(previous._id) === String(user._id)
          ? { ...previous, ...updatedUser }
          : previous
      );
      setPaymentMessage(data.message || "Payment verified and member activated.");
      await fetchUsers();
    } catch (error) {
      setPaymentError(error.message || "Failed to verify payment.");
    } finally {
      setVerifyingPayment(false);
    }
  }

  // Open role popup
  function openRoleModal(user) {
    setRoleUser(user);
    setSelectedRole(user?.role || "USER");
    setRoleError("");
    setRoleSuccess("");
    setRoleModal(true);
  }
  // Close role popup
  function closeRoleModal() {
    if (savingRole) return;
    setRoleModal(false);
    setRoleUser(null);
    setRoleError("");
    setRoleSuccess("");
  }
  // Save role
  async function updateMemberRole() {
    if (!roleUser?._id) {
      setRoleError("Member information is missing.");
      return;
    }
    if (selectedRole === (roleUser.role || "USER")) {
      setRoleError("Please select a different role.");
      return;
    }
    try {
      setSavingRole(true);
      setRoleError("");
      setRoleSuccess("");
      const response = await fetch(
        `/api/admin/users/${roleUser._id}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            role: selectedRole,
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.message || "Failed to update member role."
        );
      }
      // Update the table immediately
      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user._id === roleUser._id
            ? { ...user, role: selectedRole }
            : user
        )
      );
      setRoleUser((previousUser) =>
        previousUser
          ? { ...previousUser, role: selectedRole }
          : previousUser
      );
      setRoleSuccess(
        data.message || "Member role updated successfully."
      );
      window.setTimeout(() => {
        setRoleModal(false);
        setRoleUser(null);
        setRoleSuccess("");
      }, 1000);
    } catch (error) {
      console.error("UPDATE MEMBER ROLE ERROR:", error);
      setRoleError(
        error.message || "Failed to update member role."
      );
    } finally {
      setSavingRole(false);
    }
  }
  return (
    <>
      <div className="space-y-6 font-sans">
        {/* Page heading */}
        <div>
          <h1 className="text-2xl font-bold text-white">
            Users
          </h1>
          <p className="mt-1 text-sm text-white/40 font-sans">
            Manage Purple Club members from the admin panel.
          </p>
        </div>
        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            icon={<Users size={20} />}
            label="Total Members"
            value={pagination.total}
          />
          <StatCard
            icon={<UserCheck size={20} />}
            label="Showing"
            value={users.length}
          />
          <StatCard
            icon={<UserX size={20} />}
            label="Current Page"
            value={pagination.page}
          />
        </div>
        {/* Search and filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, mobile or referral code..."
              className="h-11 w-full rounded-xl border border-white/10 bg-black/20 pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#b9d63b]/40"
            />
          </div>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="h-11 rounded-xl border border-white/10 bg-[#17111f] px-4 text-sm text-white outline-none"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        {/* Users table */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px]">
              <thead>
                <tr className="border-b border-white/10 text-left">
                  <TableHeading>Member</TableHeading>
                  <TableHeading>Contact</TableHeading>
                  <TableHeading>Referral Code</TableHeading>
                  <TableHeading>Status</TableHeading>
                  <TableHeading>Role</TableHeading>
                  <th className="px-6 py-4 text-right text-xs font-medium uppercase tracking-wider text-white/40">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-14 text-center text-sm text-white/40"
                    >
                      Loading members...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-14 text-center text-sm text-white/40"
                    >
                      No members found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <UserRow
                      key={user._id}
                      user={user}
                      onMembership={() =>
                        openMembershipModal(user)
                      }
                      onRole={() => openRoleModal(user)}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
          {/* Pagination */}
          {!loading && pagination.totalPages > 0 && (
            <div className="flex items-center justify-between border-t border-white/10 px-6 py-4">
              <p className="text-sm text-white/40">
                Page {pagination.page} of {pagination.totalPages}
                <span className="ml-2">
                  ({pagination.total} members)
                </span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.max(1, current - 1))
                  }
                  disabled={page <= 1}
                  className="rounded-lg border border-white/10 p-2 text-white/60 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Previous page"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) =>
                      Math.min(pagination.totalPages, current + 1)
                    )
                  }
                  disabled={page >= pagination.totalPages}
                  className="rounded-lg border border-white/10 p-2 text-white/60 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Next page"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
{/* Membership popup */}
{membershipModal && (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
    onMouseDown={(event) => {
      if (
        event.target === event.currentTarget &&
        !creatingMembership
      ) {
        closeMembershipModal();
      }
    }}
  >
    <div className="my-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#17111f] shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Activate Membership
          </h2>
          <p className="mt-1 text-sm text-white/40">
            Select a membership plan for this member.
          </p>
        </div>
        <button
          type="button"
          onClick={closeMembershipModal}
          disabled={creatingMembership}
          className="rounded-lg p-2 text-white/40 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
          aria-label="Close membership dialog"
        >
          <X size={20} />
        </button>
      </div>
      <div className="space-y-5 p-6">
        {/* Member details */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs uppercase tracking-wider text-white/30">
            Member
          </p>
          <p className="mt-2 font-semibold text-white">
            {selectedUser?.name || "Unnamed Member"}
          </p>
          <p className="mt-1 break-all text-sm text-white/40">
            {selectedUser?.email ||
              selectedUser?.mobile ||
              "—"}
          </p>
        </div>
        {/* Legacy members may not have payment fields; only render this section when fields exist. */}
        {(selectedUser?.paymentStatus != null ||
          selectedUser?.paymentReference != null ||
          selectedUser?.registrationStatus != null ||
          selectedUser?.registrationPlan != null ||
          selectedUser?.paymentAmount != null ||
          selectedUser?.paymentSubmittedAt != null) && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">Registration payment</h3>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                ["VERIFIED", "SUCCESS", "PAID"].includes(String(selectedUser?.paymentStatus || "").toUpperCase())
                  ? "bg-[#b9d63b]/10 text-[#b9d63b]"
                  : "bg-amber-500/10 text-amber-300"
              }`}>
                {selectedUser?.paymentStatus || "No payment status"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <PaymentDetail label="Plan" value={selectedUser?.registrationPlan} />
              <PaymentDetail label="Amount" value={
                selectedUser?.paymentAmount != null
                  ? `₹${Number(selectedUser.paymentAmount).toLocaleString("en-IN")}`
                  : selectedUser?.amount != null
                    ? `₹${Number(selectedUser.amount).toLocaleString("en-IN")}`
                    : null
              } />
              <PaymentDetail label="Payment reference" value={selectedUser?.paymentReference} />
              <PaymentDetail label="Registration status" value={selectedUser?.registrationStatus} />
              <PaymentDetail label="Payment submitted" value={formatDate(selectedUser?.paymentSubmittedAt || selectedUser?.paymentReferenceSubmittedAt)} />
              <PaymentDetail label="Payment verified" value={formatDate(selectedUser?.paymentVerifiedAt)} />
            </div>
            {paymentError && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{paymentError}</p>}
            {paymentMessage && <p role="status" className="rounded-lg bg-[#b9d63b]/10 px-3 py-2 text-xs text-[#b9d63b]">{paymentMessage}</p>}
            {selectedUser?.paymentReference &&
              !["VERIFIED", "SUCCESS", "PAID"].includes(String(selectedUser?.paymentStatus || "").toUpperCase()) && (
              <button
                type="button"
                onClick={() => verifyPayment(selectedUser)}
                disabled={verifyingPayment}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#c7e34d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check size={16} />
                {verifyingPayment ? "Verifying payment..." : "Verify payment and activate member"}
              </button>
            )}
          </div>
        )}
        {/* Membership plan selection */}
        <div>
          <p className="mb-3 text-sm font-medium text-white/70">
            Choose membership plan
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Purple Membership */}
            <button
              type="button"
              onClick={() => {
                setMembershipPlan("PURPLE_MEMBERSHIP");
                setSelectedClubId("");
                setClubSearch("");
                setMembershipError("");
              }}
              disabled={creatingMembership}
              className={`rounded-xl border p-4 text-left transition ${
                membershipPlan === "PURPLE_MEMBERSHIP"
                  ? "border-[#b9d63b] bg-[#b9d63b]/[0.08]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">
                    Purple Membership
                  </p>
                  <p className="mt-1 text-xs text-white/40">
                    Standard membership
                  </p>
                </div>
                {membershipPlan === "PURPLE_MEMBERSHIP" && (
                  <Check
                    size={18}
                    className="shrink-0 text-[#b9d63b]"
                  />
                )}
              </div>
              <p className="mt-4 text-2xl font-bold text-[#b9d63b]">
                ₹{purpleMembershipInfo.amount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-white/40">
                {purpleMembershipInfo.isFirstMembership
                  ? "First membership · T-shirt and body assessment included"
                  : "Renewal · T-shirt and body assessment not included"}
              </p>
            </button>
            {/* Charter Membership */}
            <button
              type="button"
              onClick={() => {
                setMembershipPlan("CHARTER_MEMBERSHIP");
                setSelectedClubId("");
                setClubSearch("");
                setMembershipError("");
              }}
              disabled={creatingMembership}
              className={`rounded-xl border p-4 text-left transition ${
                membershipPlan === "CHARTER_MEMBERSHIP"
                  ? "border-[#b9d63b] bg-[#b9d63b]/[0.08]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">
                    Charter Membership
                  </p>
                  <p className="mt-1 text-xs text-white/40">
                    Club-specific membership
                  </p>
                </div>
                {membershipPlan === "CHARTER_MEMBERSHIP" && (
                  <Check
                    size={18}
                    className="shrink-0 text-[#b9d63b]"
                  />
                )}
              </div>
              <p className="mt-4 text-2xl font-bold text-[#b9d63b]">
                ₹14,999
              </p>
              <p className="mt-1 text-xs text-white/40">
                Valid for 1 year · Maximum 150 per club
              </p>
            </button>
            {/* Charter Coach */}
            <button
              type="button"
              onClick={() => {
                setMembershipPlan("CHARTER_COACH");
                setSelectedClubId("");
                setClubSearch("");
                setMembershipError("");
              }}
              disabled={creatingMembership}
              className={`rounded-xl border p-4 text-left transition ${
                membershipPlan === "CHARTER_COACH"
                  ? "border-[#b9d63b] bg-[#b9d63b]/[0.08]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">Charter Coach</p>
                  <p className="mt-1 text-xs text-white/40">Club-specific charter coach plan</p>
                </div>
                {membershipPlan === "CHARTER_COACH" && <Check size={18} className="shrink-0 text-[#b9d63b]" />}
              </div>
              <p className="mt-4 text-2xl font-bold text-[#b9d63b]">₹14,999</p>
              <p className="mt-1 text-xs text-white/40">Valid for 1 year · Shared club limit of 150</p>
            </button>
          </div>
        </div>
        {/* Charter club selection */}
        {(membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH") && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Select club
              </h3>
              <p className="mt-1 text-xs text-white/40">
                Only clubs with available charter slots can be selected.
              </p>
            </div>
            {/* Search input */}
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
              />
              <input
                type="text"
                value={clubSearch}
                onChange={(event) => {
                  setClubSearch(event.target.value);
                  setSelectedClubId("");
                }}
                placeholder="Search by club name, city or area..."
                disabled={creatingMembership || loadingCharterClubs}
                className="w-full rounded-xl border border-white/10 bg-black/20 py-3 pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#b9d63b]/50 disabled:opacity-50"
              />
            </div>
            {/* Filter clubs */}
            {(() => {
              const filteredClubs = charterClubs.filter((club) => {
                const search = clubSearch.trim().toLowerCase();
                if (!search) return true;
                return [
                  club.name,
                  club.city,
                  club.area,
                  club.location,
                ]
                  .filter(Boolean)
                  .some((value) =>
                    String(value).toLowerCase().includes(search)
                  );
              });
              if (loadingCharterClubs) {
                return (
                  <div className="rounded-lg border border-white/10 p-4 text-center text-sm text-white/40">
                    Loading clubs...
                  </div>
                );
              }
              if (filteredClubs.length === 0) {
                return (
                  <div className="rounded-lg border border-white/10 p-4 text-center text-sm text-white/40">
                    No clubs found.
                  </div>
                );
              }
              return (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {filteredClubs.map((club) => {
                    const memberCount = Number(
                      club.charterMemberCount ?? 0
                    );
                    const slotsRemaining = Number(
                      club.slotsRemaining ?? Math.max(0, 150 - memberCount)
                    );
                    const available =
                      club.isAvailable === true &&
                      club.isCharterMembershipAvailable === true &&
                      slotsRemaining > 0;
                    const selected =
                      String(selectedClubId) === String(club._id);
                    return (
                      <button
                        key={club._id}
                        type="button"
                        disabled={!available || creatingMembership}
                        onClick={() =>
                          setSelectedClubId(String(club._id))
                        }
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-[#b9d63b] bg-[#b9d63b]/[0.08]"
                            : available
                              ? "border-white/10 bg-white/[0.02] hover:border-white/20"
                              : "cursor-not-allowed border-white/5 bg-white/[0.01] opacity-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {club.name}
                            </p>
                            <p className="mt-1 text-xs text-white/40">
                              {[club.area, club.city]
                                .filter(Boolean)
                                .join(", ") || "Location not specified"}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                              available
                                ? "bg-[#b9d63b]/10 text-[#b9d63b]"
                                : "bg-red-500/10 text-red-400"
                            }`}
                          >
                            {available ? "Available" : "Unavailable"}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span className="text-xs text-white/40">
                            Charter members
                          </span>
                          <span className="text-xs font-medium text-white/70">
                            {memberCount}/150
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all ${
                              available ? "bg-[#b9d63b]" : "bg-red-400"
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                (memberCount / 150) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <p className="mt-2 text-xs text-white/40">
                          {available
                            ? `${slotsRemaining} ${
                                slotsRemaining === 1 ? "slot" : "slots"
                              } remaining`
                            : club.isCharterMembershipAvailable !== true
                              ? "Charter membership is disabled for this club"
                              : "No charter slots remaining"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
            {/* Selected club summary */}
            {selectedClubId &&
              (() => {
                const selectedClub = charterClubs.find(
                  (club) =>
                    String(club._id) === String(selectedClubId)
                );
                if (!selectedClub) return null;
                return (
                  <div className="rounded-lg border border-[#b9d63b]/20 bg-[#b9d63b]/[0.06] p-3">
                    <div className="flex items-center gap-2">
                      <Check
                        size={16}
                        className="text-[#b9d63b]"
                      />
                      <p className="text-sm font-medium text-white">
                        {selectedClub.name}
                      </p>
                    </div>
                    <p className="mt-1 pl-6 text-xs text-white/40">
                      {selectedClub.slotsRemaining} slots remaining
                    </p>
                  </div>
                );
              })()}
          </div>
        )}
        {/* Price summary */}
        <div className="rounded-xl border border-[#b9d63b]/20 bg-[#b9d63b]/[0.06] p-4">
          <p className="text-sm text-white/50">
            Membership price
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-3">
            <p className="text-2xl font-bold text-[#b9d63b]">
              {(membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH")
                ? "₹14,999"
                : `₹${purpleMembershipInfo.amount.toLocaleString("en-IN")}`}
            </p>
            {(membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH") && (
              <span className="text-xs text-white/40">
                Per year
              </span>
            )}
          </div>
          {membershipPlan === "PURPLE_MEMBERSHIP" && (
            <p className="mt-2 text-xs text-white/50">
              {purpleMembershipInfo.isFirstMembership
                ? "Includes T-shirt and body assessment."
                : "Renewal price. First-membership benefits are not included."}
            </p>
          )}
          {(membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH") && (
            <p className="mt-2 text-xs text-white/50">
              Includes community event volunteer access.
            </p>
          )}
        </div>
        {/* Error message */}
        {membershipError && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400"
          >
            {membershipError}
          </p>
        )}
        {/* Success message */}
        {membershipSuccess && (
          <p
            role="status"
            className="rounded-lg border border-[#b9d63b]/20 bg-[#b9d63b]/10 px-3 py-2 text-sm text-[#b9d63b]"
          >
            {membershipSuccess}
          </p>
        )}
        {/* Footer actions */}
        <div className="flex gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={closeMembershipModal}
            disabled={creatingMembership}
            className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/60 transition hover:bg-white/5 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={createMembership}
            disabled={
              creatingMembership ||
              !!membershipSuccess ||
              ((membershipPlan === "CHARTER_MEMBERSHIP" || membershipPlan === "CHARTER_COACH") &&
                (!selectedClubId ||
                  !charterClubs.some((club) => {
                    const slotsRemaining = Number(
                      club.slotsRemaining ?? 0
                    );
                    return (
                      String(club._id) === String(selectedClubId) &&
                      club.isAvailable === true &&
                      club.isCharterMembershipAvailable === true &&
                      slotsRemaining > 0
                    );
                  })))
            }
            className="flex-1 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#c7e34d] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {creatingMembership
              ? "Activating..."
              : membershipPlan === "CHARTER_COACH"
                ? "Activate Charter Coach · ₹14,999"
                : membershipPlan === "CHARTER_MEMBERSHIP"
                  ? "Activate Charter · ₹14,999"
                  : `Activate · ₹${purpleMembershipInfo.amount.toLocaleString("en-IN")}`}
          </button>
        </div>
      </div>
    </div>
  </div>
)}
      {/* Change role popup */}
      {roleModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !savingRole
            ) {
              closeRoleModal();
            }
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#17111f] shadow-2xl">
            {/* Popup header */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Change Member Role
                </h2>
                <p className="mt-1 text-sm text-white/40">
                  Choose the access level for this member.
                </p>
              </div>
              <button
                type="button"
                onClick={closeRoleModal}
                disabled={savingRole}
                aria-label="Close role dialog"
                className="rounded-lg p-2 text-white/40 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-5 p-6">
              {/* Member details */}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs uppercase tracking-wider text-white/30">
                  Member
                </p>
                <p className="mt-2 font-semibold text-white">
                  {roleUser?.name || "Unnamed Member"}
                </p>
                <p className="mt-1 text-sm text-white/40">
                  {roleUser?.email || roleUser?.mobile || "—"}
                </p>
                <p className="mt-2 text-xs text-white/40">
                  Current role: {formatRole(roleUser?.role)}
                </p>
              </div>
              {/* Role choices */}
              <div className="space-y-3">
                <p className="text-sm font-medium text-white/70">
                  Select role
                </p>
                {ROLE_OPTIONS.map((option) => {
                  const active = selectedRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSelectedRole(option.value)}
                      disabled={savingRole}
                      aria-pressed={active}
                      className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${
                        active
                          ? "border-[#b9d63b]/50 bg-[#b9d63b]/[0.08]"
                          : "border-white/10 bg-white/[0.02] hover:border-white/20"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? "bg-[#b9d63b]/15 text-[#b9d63b]"
                            : "bg-white/5 text-white/50"
                        }`}
                      >
                        <ShieldCheck size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-white">
                          {option.title}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-white/40">
                          {option.description}
                        </span>
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? "border-[#b9d63b] bg-[#b9d63b] text-black"
                            : "border-white/20 text-transparent"
                        }`}
                      >
                        <Check size={12} />
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Errors and success */}
              {roleError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400"
                >
                  {roleError}
                </p>
              )}
              {roleSuccess && (
                <p
                  role="status"
                  className="rounded-lg border border-[#b9d63b]/20 bg-[#b9d63b]/10 px-3 py-2 text-sm text-[#b9d63b]"
                >
                  {roleSuccess}
                </p>
              )}
              {/* Popup actions */}
              <div className="flex gap-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={closeRoleModal}
                  disabled={savingRole}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/60 transition hover:bg-white/5 disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={updateMemberRole}
                  disabled={
                    savingRole ||
                    !roleUser ||
                    selectedRole === (roleUser?.role || "USER") ||
                    !!roleSuccess
                  }
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#c7e34d] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <UserCog size={16} />
                  {savingRole ? "Saving..." : "Save Role"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
function PaymentDetail({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-white/35">{label}</p>
      <p className="mt-1 break-words text-xs text-white/75">{value || "Not available"}</p>
    </div>
  );
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatCard({ icon, label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-[#b9d63b]/10 p-3 text-[#b9d63b]">
          {icon}
        </div>
        <div>
          <p className="text-sm text-white/40">{label}</p>
          <p className="text-2xl font-bold text-white">{value}</p>
        </div>
      </div>
    </div>
  );
}
function TableHeading({ children }) {
  return (
    <th className="px-6 py-4 text-xs font-medium uppercase tracking-wider text-white/40">
      {children}
    </th>
  );
}
function UserRow({ user, onMembership, onRole }) {
  return (
    <tr className="border-b border-white/5 last:border-0 hover:bg-white/[0.02] font-sans">
      {/* Member */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#b9d63b]/10 text-sm font-semibold text-[#b9d63b]">
            {user?.name?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-white">
              {user?.name || "Unnamed Member"}
            </p>
            <p className="mt-1 text-xs text-white/40">
              {user?.city || "—"}
            </p>
          </div>
        </div>
      </td>
      {/* Contact */}
      <td className="px-6 py-4">
        <div>
          <p className="text-sm text-white">{user?.email || "—"}</p>
          <p className="mt-1 text-xs text-white/40">
            {user?.mobile || "—"}
          </p>
        </div>
      </td>
      {/* Referral */}
      <td className="px-6 py-4">
        <span className="rounded-lg bg-white/5 px-2.5 py-1 text-xs text-white/60">
          {user?.referralCode || "—"}
        </span>
      </td>
      {/* Status */}
      <td className="px-6 py-4">
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
            user?.isActive
              ? "bg-[#b9d63b]/10 text-[#b9d63b]"
              : "bg-red-500/10 text-red-400"
          }`}
        >
          {user?.isActive ? "Active" : "Inactive"}
        </span>
      </td>
      {/* Role */}
      <td className="px-6 py-4">
        <span className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-white/70">
          <ShieldCheck size={14} className="text-[#b9d63b]" />
          {formatRole(user?.role)}
        </span>
      </td>
      {/* Actions */}
      <td className="px-6 py-4 text-right">
        <div className="flex items-center justify-end gap-2">
          <Link
            href={`/dashboard/users/${user._id}`}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/60 transition hover:border-[#b9d63b]/30 hover:text-[#b9d63b]"
          >
            <Eye size={14} />
            View
          </Link>
          <button
            type="button"
            onClick={onMembership}
            className="inline-flex items-center gap-2 rounded-lg border border-[#b9d63b]/20 bg-[#b9d63b]/5 px-3 py-2 text-xs text-[#b9d63b] transition hover:bg-[#b9d63b]/10"
          >
            <CreditCard size={14} />
            Membership
          </button>
          <button
            type="button"
            onClick={onRole}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/60 transition hover:border-[#b9d63b]/30 hover:text-[#b9d63b]"
          >
            <UserCog size={14} />
            Change Role
          </button>
        </div>
      </td>
    </tr>
  );
}