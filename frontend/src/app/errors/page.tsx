import { Suspense } from "react";
import ErrorsPageClient from "@/components/errors/ErrorsPageClient";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export default function ErrorsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ErrorsPageClient />
    </Suspense>
  );
}
