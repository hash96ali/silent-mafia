import type { Metadata } from "next";
import { DisplayApp } from "@/challenge/ui/display/DisplayApp";

export const metadata: Metadata = { title: "شاشة العرض · فعاليات استراحة التحدي" };

export default async function DisplayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <DisplayApp code={code.toUpperCase()} />;
}
