import type { Metadata } from "next";
import { HostApp } from "@/challenge/ui/host/HostApp";

export const metadata: Metadata = { title: "لوحة المقدّم · التحدي Arena" };

export default function HostPage() {
  return <HostApp />;
}
