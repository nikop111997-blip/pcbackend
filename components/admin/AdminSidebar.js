"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  GitBranch,
  Ticket,
  QrCode,
  CalendarDays,
  Wallet,
  Trophy,
  Settings,
  LogOut,
  X,
  Building,
  ChevronDown,
} from "lucide-react";
import { signOut } from "next-auth/react";

const menu = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    title: "Users",
    href: "/dashboard/users",
    icon: Users,
  },
  {
    title: "Club Management",
    icon: Building,
    submenu: [
      {
        title: "Club",
        href: "/dashboard/club-management",
        exact: true,
      },
      {
        title: "Club Operations",
        href: "/dashboard/club-management/operations",
      },
    ],
  },
  {
    title: "Memberships",
    href: "/dashboard/memberships",
    icon: CreditCard,
  },
  {
    title: "Referrals",
    href: "/dashboard/referrals",
    icon: GitBranch,
  },
  {
    title: "Guest Passes",
    href: "/dashboard/guest-passes",
    icon: Ticket,
  },
  {
    title: "Attendance",
    href: "/dashboard/attendance",
    icon: QrCode,
  },
  {
    title: "Events",
    href: "/dashboard/events",
    icon: CalendarDays,
  },
  {
    title: "Payments",
    href: "/dashboard/payments",
    icon: Wallet,
  },
  {
    title: "Rewards",
    href: "/dashboard/rewards",
    icon: Trophy,
  },
];

const matchPath = (pathname, href, exact = false) => {
  if (!pathname) return false;
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
};

export default function AdminSidebar({ open, onClose }) {
  const pathname = usePathname();
  const [expandedMenus, setExpandedMenus] = useState({});

  const isActive = (href, exact = false) => matchPath(pathname, href, exact);

  // Automatically expand a menu if one of its sub-items is the active route
  useEffect(() => {
    menu.forEach((item) => {
      if (item.submenu) {
        const isChildActive = item.submenu.some((sub) =>
          matchPath(pathname, sub.href, sub.exact)
        );
        if (isChildActive) {
          setExpandedMenus((prev) => ({ ...prev, [item.title]: true }));
        }
      }
    });
  }, [pathname]);

  const toggleMenu = (title) => {
    setExpandedMenus((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <>
      {/* Mobile Overlay */}
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      <aside
        className={`
          fixed left-0 top-0 z-50 h-screen w-64
          border-r border-white/10
          bg-[#120d1b]
          font-sans
          transition-transform duration-300
          lg:translate-x-0
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
            <Link href="/dashboard" className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#b9d63b] font-black text-black">
                P
              </div>

              <div>
                <h1 className="text-lg font-bold text-white">PURPLE</h1>
                <p className="text-[10px] tracking-[0.2em] text-white/40">
                  ADMIN
                </p>
              </div>
            </Link>

            <button
              onClick={onClose}
              className="text-white/50 hover:text-white lg:hidden"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-5">
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/30">
              Management
            </p>

            <div className="space-y-1">
              {menu.map((item) => {
                const Icon = item.icon;

                // Items with submenus
                if (item.submenu) {
                  const isExpanded = expandedMenus[item.title];
                  const isAnyChildActive = item.submenu.some((sub) =>
                    isActive(sub.href, sub.exact)
                  );

                  return (
                    <div key={item.title} className="flex flex-col gap-1">
                      <button
                        onClick={() => toggleMenu(item.title)}
                        className={`
                          flex w-full items-center justify-between rounded-xl
                          px-3 py-3 text-sm font-medium
                          transition-all
                          ${
                            isAnyChildActive
                              ? "bg-white/5 text-white"
                              : "text-white/60 hover:bg-white/5 hover:text-white"
                          }
                        `}
                      >
                        <div className="flex items-center gap-3">
                          <Icon size={18} />
                          <span>{item.title}</span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`transition-transform duration-200 ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {/* Submenu Dropdown */}
                      {isExpanded && (
                        <div className="ml-9 flex flex-col gap-1">
                          {item.submenu.map((sub) => {
                            const isSubActive = isActive(sub.href, sub.exact);
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                onClick={onClose}
                                className={`
                                  block rounded-xl px-3 py-2.5 text-sm font-medium transition-all
                                  ${
                                    isSubActive
                                      ? "bg-[#b9d63b] text-black shadow-lg shadow-[#b9d63b]/10"
                                      : "text-white/50 hover:bg-white/5 hover:text-white"
                                  }
                                `}
                              >
                                {sub.title}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                // Standard menu items
                const active = isActive(item.href, item.exact);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`
                      flex items-center gap-3 rounded-xl
                      px-3 py-3 text-sm font-medium
                      transition-all
                      ${
                        active
                          ? "bg-[#b9d63b] text-black shadow-lg shadow-[#b9d63b]/10"
                          : "text-white/60 hover:bg-white/5 hover:text-white"
                      }
                    `}
                  >
                    <Icon size={18} />
                    <span>{item.title}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-8">
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/30">
                System
              </p>

              <Link
                href="/dashboard/settings"
                onClick={onClose}
                className={`
                  flex items-center gap-3 rounded-xl
                  px-3 py-3 text-sm font-medium
                  transition-all
                  ${
                    isActive("/dashboard/settings")
                      ? "bg-[#b9d63b] text-black shadow-lg shadow-[#b9d63b]/10"
                      : "text-white/60 hover:bg-white/5 hover:text-white"
                  }
                `}
              >
                <Settings size={18} />
                <span>Settings</span>
              </Link>
            </div>
          </nav>

          {/* Bottom */}
          <div className="border-t border-white/10 p-4">
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}