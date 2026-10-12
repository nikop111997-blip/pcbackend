
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  MapPin,
  Pencil,
  Trash2,
  Building2,
  X,
  LoaderCircle,
  Power,
  Crown,
  Check,
} from "lucide-react";

const EMPTY_FORM = {
  name: "",
  city: "",
  area: "",
  location: "",
  isCharterMembershipAvailable: false,
};

const inputClass =
  "w-full rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 text-sm text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-[#d3ff50] focus:ring-2 focus:ring-[#d3ff50]/10";

export default function ClubsClient() {
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadClubs = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch("/api/admin/clubs", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load clubs");
      }

      setClubs(data.clubs || []);
    } catch (err) {
      setError(err.message || "Failed to load clubs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  function openCreateModal() {
    setEditingClub(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setModalOpen(true);
  }

  function openEditModal(club) {
    setEditingClub(club);
    setForm({
      name: club.name || "",
      city: club.city || "",
      area: club.area || "",
      location: club.location || "",
      isCharterMembershipAvailable:
        club.isCharterMembershipAvailable === true,
    });
    setError("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingClub(null);
    setForm({ ...EMPTY_FORM });
    setError("");
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    const payload = {
      name: form.name.trim(),
      city: form.city.trim(),
      area: form.area.trim(),
      location: form.location.trim(),
      isCharterMembershipAvailable:
        form.isCharterMembershipAvailable === true,
    };

    if (
      !payload.name ||
      !payload.city ||
      !payload.area ||
      !payload.location
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        editingClub
          ? `/api/admin/clubs/${editingClub._id}`
          : "/api/admin/clubs",
        {
          method: editingClub ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save club");
      }

      const message = editingClub
        ? "Club updated successfully."
        : "Club created successfully.";

      setModalOpen(false);
      setEditingClub(null);
      setForm({ ...EMPTY_FORM });
      setNotice(message);

      await loadClubs();
    } catch (err) {
      setError(err.message || "Unable to save club");
    } finally {
      setSaving(false);
    }
  }

  async function updateClub(club, updates, successMessage) {
    setError("");
    setNotice("");
    setBusyId(club._id);

    try {
      const response = await fetch(
        `/api/admin/clubs/${club._id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update club");
      }

      setNotice(successMessage);
      await loadClubs();
    } catch (err) {
      setError(err.message || "Unable to update club");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(club) {
    const nextStatus =
      club.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    const confirmed = window.confirm(
      `${nextStatus === "ACTIVE" ? "Activate" : "Deactivate"} "${club.name}"?`
    );

    if (!confirmed) return;

    await updateClub(
      club,
      { status: nextStatus },
      `${club.name} is now ${nextStatus.toLowerCase()}.`
    );
  }

  async function toggleCharterAvailability(club) {
    const nextValue = !club.isCharterMembershipAvailable;

    await updateClub(
      club,
      { isCharterMembershipAvailable: nextValue },
      `Charter Membership is now ${
        nextValue ? "available" : "unavailable"
      } for ${club.name}.`
    );
  }

  async function deleteClub(club) {
    const confirmed = window.confirm(
      `Permanently delete "${club.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");
    setBusyId(club._id);

    try {
      const response = await fetch(
        `/api/admin/clubs/${club._id}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete club");
      }

      setNotice("Club deleted successfully.");
      await loadClubs();
    } catch (err) {
      setError(err.message || "Unable to delete club");
    } finally {
      setBusyId(null);
    }
  }

  const filteredClubs = clubs.filter((club) => {
    const text = [
      club.name,
      club.city,
      club.area,
      club.location,
    ]
      .join(" ")
      .toLowerCase();

    return (
      text.includes(search.toLowerCase()) &&
      (filter === "ALL" || club.status === filter)
    );
  });

  const activeCount = clubs.filter(
    (club) => club.status === "ACTIVE"
  ).length;

  const inactiveCount = clubs.length - activeCount;

  const charterCount = clubs.filter(
    (club) => club.isCharterMembershipAvailable === true
  ).length;

  return (
    <div className="min-h-screen bg-neutral-950 p-4 font-sans text-neutral-100 sm:p-6 lg:p-8">
      <div className=" space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-neutral-500">
              <Building2 size={16} />
              <span>Admin</span>
              <span>/</span>
              <span>Club Management</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-neutral-50 sm:text-3xl">
              Purple Clubs
            </h1>

            <p className="mt-2 text-sm text-neutral-400">
              Manage club locations, operational status, and Charter
              Membership availability.
            </p>
          </div>

          <button
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d3ff50] px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-[#c4f13d]"
          >
            <Plus size={18} />
            Create Club
          </button>
        </div>

        {/* Notifications */}
        {error && !modalOpen && (
          <Alert type="error" onClose={() => setError("")}>
            {error}
          </Alert>
        )}

        {notice && (
          <Alert type="success" onClose={() => setNotice("")}>
            {notice}
          </Alert>
        )}

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Clubs" value={clubs.length} />
          <StatCard label="Active Clubs" value={activeCount} />
          <StatCard label="Inactive Clubs" value={inactiveCount} />
          <StatCard
            label="Charter Available"
            value={charterCount}
            icon={<Crown size={18} />}
          />
        </div>

        {/* Search and filter */}
        <div className="flex flex-col gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search club, city, area..."
              className={`${inputClass} pl-10`}
            />
          </div>

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className={inputClass + " sm:w-48"}
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        {/* Directory */}
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
          <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-4">
            <div>
              <h2 className="font-semibold text-neutral-100">
                Club Directory
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                Manage each club independently.
              </p>
            </div>

            <span className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-400">
              {filteredClubs.length} clubs
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-neutral-400">
              <LoaderCircle size={18} className="animate-spin" />
              Loading clubs...
            </div>
          ) : filteredClubs.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Building2
                size={36}
                className="mx-auto mb-3 text-neutral-700"
              />
              <h3 className="font-semibold text-neutral-200">
                No clubs found
              </h3>
              <p className="mt-1 text-sm text-neutral-500">
                Create a club or change your search filters.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-neutral-950 text-xs uppercase tracking-wide text-neutral-500">
                    <tr>
                      <th className="px-5 py-4">Club</th>
                      <th className="px-5 py-4">City / Area</th>
                      <th className="px-5 py-4">Location</th>
                      <th className="px-5 py-4">Club Status</th>
                      <th className="px-5 py-4">Charter</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-neutral-800">
                    {filteredClubs.map((club) => (
                      <tr
                        key={club._id}
                        className="transition hover:bg-neutral-800/40"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-neutral-100">
                            {club.name}
                          </p>
                          <p className="mt-1 text-xs text-neutral-500">
                            ID: {club._id.slice(-8)}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-medium text-neutral-200">
                            {club.city}
                          </p>
                          <p className="mt-1 text-neutral-500">
                            {club.area}
                          </p>
                        </td>

                        <td className="max-w-xs px-5 py-4 text-neutral-400">
                          <div className="flex items-start gap-2">
                            <MapPin
                              size={15}
                              className="mt-0.5 shrink-0 text-neutral-500"
                            />
                            <span>{club.location}</span>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge status={club.status} />
                        </td>

                        <td className="px-5 py-4">
                          <CharterBadge
                            available={
                              club.isCharterMembershipAvailable === true
                            }
                          />
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <ActionButton
                              title="Edit club"
                              onClick={() => openEditModal(club)}
                            >
                              <Pencil size={16} />
                            </ActionButton>

                            <ActionButton
                              title={
                                club.status === "ACTIVE"
                                  ? "Deactivate club"
                                  : "Activate club"
                              }
                              onClick={() => toggleStatus(club)}
                              disabled={busyId === club._id}
                            >
                              <Power size={16} />
                            </ActionButton>

                            <ActionButton
                              title="Delete club"
                              danger
                              onClick={() => deleteClub(club)}
                              disabled={busyId === club._id}
                            >
                              <Trash2 size={16} />
                            </ActionButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 p-4 md:hidden">
                {filteredClubs.map((club) => (
                  <div
                    key={club._id}
                    className="rounded-xl border border-neutral-800 bg-neutral-950 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-neutral-100">
                          {club.name}
                        </h3>
                        <p className="mt-1 text-sm text-neutral-400">
                          {club.city} · {club.area}
                        </p>
                      </div>

                      <StatusBadge status={club.status} />
                    </div>

                    <div className="mt-3 flex items-start gap-2 text-sm text-neutral-400">
                      <MapPin
                        size={16}
                        className="mt-0.5 shrink-0"
                      />
                      <span>{club.location}</span>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-neutral-800 pt-3">
                      <CharterBadge
                        available={
                          club.isCharterMembershipAvailable === true
                        }
                      />

                      <div className="flex gap-2">
                        <ActionButton
                          title="Edit club"
                          onClick={() => openEditModal(club)}
                        >
                          <Pencil size={16} />
                        </ActionButton>

                        <ActionButton
                          title="Toggle club status"
                          onClick={() => toggleStatus(club)}
                          disabled={busyId === club._id}
                        >
                          <Power size={16} />
                        </ActionButton>

                        <ActionButton
                          title="Delete club"
                          danger
                          onClick={() => deleteClub(club)}
                          disabled={busyId === club._id}
                        >
                          <Trash2 size={16} />
                        </ActionButton>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === club._id}
                      onClick={() => toggleCharterAvailability(club)}
                      className="mt-3 w-full rounded-lg border border-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-900 disabled:opacity-50"
                    >
                      {club.isCharterMembershipAvailable
                        ? "Disable Charter Membership"
                        : "Enable Charter Membership"}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Create/Edit modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
            <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950">
              <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-neutral-100">
                    {editingClub ? "Edit Club" : "Create Club"}
                  </h2>
                  <p className="mt-1 text-sm text-neutral-500">
                    Configure club details and membership availability.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-50"
                  aria-label="Close modal"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5 p-6">
                {error && (
                  <Alert type="error" onClose={() => setError("")}>
                    {error}
                  </Alert>
                )}

                <FormField label="Club Name">
                  <input
                    name="name"
                    value={form.name}
                    onChange={updateField}
                    placeholder="e.g. Purple Club Vaishali Nagar"
                    required
                    maxLength={100}
                    className={inputClass}
                  />
                </FormField>

                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="City">
                    <input
                      name="city"
                      value={form.city}
                      onChange={updateField}
                      placeholder="e.g. Jaipur"
                      required
                      maxLength={100}
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Area">
                    <input
                      name="area"
                      value={form.area}
                      onChange={updateField}
                      placeholder="e.g. Vaishali Nagar"
                      required
                      maxLength={150}
                      className={inputClass}
                    />
                  </FormField>
                </div>

                <FormField label="Full Location / Address">
                  <textarea
                    name="location"
                    value={form.location}
                    onChange={updateField}
                    placeholder="Enter the complete club address"
                    required
                    maxLength={500}
                    rows={3}
                    className={inputClass + " resize-y"}
                  />
                </FormField>

                {/* Charter Membership toggle */}
                <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex gap-3">
                      <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-2.5 text-[#d3ff50]">
                        <Crown size={20} />
                      </div>

                      <div>
                        <p className="font-semibold text-neutral-100">
                          Charter Membership
                        </p>
                        <p className="mt-1 max-w-xs text-xs leading-5 text-neutral-400">
                          Control whether Charter Membership is available
                          for this club.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-label="Charter Membership availability"
                      aria-checked={
                        form.isCharterMembershipAvailable
                      }
                      onClick={() =>
                        setForm((previous) => ({
                          ...previous,
                          isCharterMembershipAvailable:
                            !previous.isCharterMembershipAvailable,
                        }))
                      }
                      className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${
                        form.isCharterMembershipAvailable
                          ? "bg-[#d3ff50]"
                          : "bg-neutral-700"
                      }`}
                    >
                      <span
                        className={`absolute top-1 flex h-5 w-5 items-center justify-center rounded-full transition-all ${
                          form.isCharterMembershipAvailable
                            ? "left-6 bg-neutral-950"
                            : "left-1 bg-neutral-300"
                        }`}
                      >
                        {form.isCharterMembershipAvailable && (
                          <Check
                            size={12}
                            className="text-[#d3ff50]"
                          />
                        )}
                      </span>
                    </button>
                  </div>

                  <div className="mt-4 border-t border-neutral-800 pt-3">
                    <span
                      className={`inline-flex items-center gap-2 text-xs font-semibold ${
                        form.isCharterMembershipAvailable
                          ? "text-[#d3ff50]"
                          : "text-neutral-500"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          form.isCharterMembershipAvailable
                            ? "bg-[#d3ff50]"
                            : "bg-neutral-600"
                        }`}
                      />
                      {form.isCharterMembershipAvailable
                        ? "Charter Membership Available"
                        : "Charter Membership Unavailable"}
                    </span>
                  </div>
                </div>

                {!editingClub && (
                  <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-sm text-neutral-400">
                    New clubs will be created as{" "}
                    <span className="font-semibold text-neutral-200">
                      Inactive
                    </span>
                    . Activate the club separately when it is ready.
                  </div>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-neutral-800 pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-xl border border-neutral-800 px-5 py-3 text-sm font-semibold text-neutral-300 hover:bg-neutral-900 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#d3ff50] px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-[#c4f13d] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving && (
                      <LoaderCircle
                        size={16}
                        className="animate-spin"
                      />
                    )}

                    {saving
                      ? "Saving..."
                      : editingClub
                        ? "Save Changes"
                        : "Create Club"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FormField({ label, children }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-neutral-200">
        {label}
      </span>
      {children}
    </label>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-neutral-400">{label}</p>
        {icon && (
          <span className="text-[#d3ff50]">{icon}</span>
        )}
      </div>
      <p className="mt-3 text-3xl font-bold text-neutral-50">
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ status }) {
  const active = status === "ACTIVE";

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${
        active
          ? "border-green-500/20 bg-green-500/10 text-green-400"
          : "border-neutral-700 bg-neutral-800 text-neutral-400"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function CharterBadge({ available }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
        available
          ? "border-[#d3ff50]/20 bg-[#d3ff50]/10 text-[#d3ff50]"
          : "border-neutral-700 bg-neutral-800 text-neutral-500"
      }`}
    >
      <Crown size={12} />
      {available ? "Available" : "Unavailable"}
    </span>
  );
}

function ActionButton({
  children,
  title,
  onClick,
  danger = false,
  disabled = false,
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border p-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "border-red-500/20 text-red-400 hover:bg-red-500/10"
          : "border-neutral-800 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
      }`}
    >
      {children}
    </button>
  );
}

function Alert({ type, children, onClose }) {
  const success = type === "success";

  return (
    <div
      role="status"
      className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-sm ${
        success
          ? "border-green-500/20 bg-green-500/10 text-green-400"
          : "border-red-500/20 bg-red-500/10 text-red-400"
      }`}
    >
      <span>{children}</span>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss message"
          className="shrink-0 opacity-70 hover:opacity-100"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
