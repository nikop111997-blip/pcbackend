import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import ClubOperationsClient from "@/components/admin/ClubOperationsClient";

export default async function ClubOperationsPage() {
  const session = await auth();

  if (session?.user?.role !== "ADMIN") {
    redirect("/login");
  }

  return (
    <main className="min-h-screen bg-[#100b16] p-4 text-white sm:p-6 lg:p-8">
      <div className="">
        <ClubOperationsClient />
      </div>
    </main>
  );
}