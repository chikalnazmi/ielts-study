"use client";
import Studio from "@/components/Studio";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
function JournalContent() {
  const write = useSearchParams().get("write") === "1";
  return <Studio key={String(write)} writing={write} />;
}
export default function Journal() {
  return (
    <Suspense>
      <JournalContent />
    </Suspense>
  );
}
