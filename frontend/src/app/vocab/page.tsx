import { Suspense } from "react";
import VocabPageClient from "@/components/vocab/VocabPageClient";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export default function VocabPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VocabPageClient />
    </Suspense>
  );
}
