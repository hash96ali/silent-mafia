import type { Metadata } from "next";
import { PreviewApp } from "./PreviewApp";

export const metadata: Metadata = { title: "معاينة الشاشتين · فعاليات استراحة التحدي" };

/** Both screens stacked, for checking a design: /preview?code=ABCD&game=football */
export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ code?: string; game?: string }> }) {
  const { code = "", game = "football" } = await searchParams;
  return <PreviewApp code={code.toUpperCase()} game={game} />;
}
