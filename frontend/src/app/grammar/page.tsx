import { Suspense } from "react";
import GrammarPageClient from "@/components/grammar/GrammarPageClient";
import { PageSkeleton } from "@/components/ui/PageSkeleton";

export default function GrammarPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GrammarPageClient />
    </Suspense>
  );
}
