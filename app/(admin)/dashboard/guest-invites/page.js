import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import GuestInvitesClient from "@/components/admin/guest-passes/GuestPassesClient";

export default async function GuestInvitesPage() {
  const session = await auth();
  if (!session?.user || String(session.user.role || "").toUpperCase() !== "ADMIN") notFound();
  return <GuestInvitesClient />
}
