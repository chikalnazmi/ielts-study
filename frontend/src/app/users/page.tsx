import { Suspense } from "react";
import AdminUsersClient from "@/components/users/AdminUsersClient";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export default function UsersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminUsersClient />
    </Suspense>
  );
}
