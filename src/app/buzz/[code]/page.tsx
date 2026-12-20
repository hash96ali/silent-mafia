import type { Metadata } from "next";
import { BuzzApp } from "@/challenge/ui/buzz/BuzzApp";

export const metadata: Metadata = { title: "زر الإجابة · التحدي Arena" };

export default async function BuzzPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <BuzzApp code={code.toUpperCase()} />;
}
