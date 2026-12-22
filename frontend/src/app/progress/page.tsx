import { Suspense } from "react";
import DashboardClient from "@/components/dashboard/DashboardClient";
import { DashboardSkeleton } from "@/components/ui/PageSkeleton";

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardClient />
    </Suspense>
  );
}
