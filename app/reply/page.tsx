import type { Metadata } from "next";
import { ReplyClient } from "@/components/record/ReplyClient";

export const metadata: Metadata = {
  title: "Reply",
};

export default async function ReplyPage({
  searchParams,
}: {
  searchParams: Promise<{
    to?: string;
    snippet?: string;
    post_id?: string;
    circle_id?: string;
  }>;
}) {
  const params = await searchParams;
  return (
    <ReplyClient
      toName={params.to?.trim() || "Family"}
      snippet={params.snippet?.trim() || ""}
      postId={params.post_id ?? null}
      circleId={params.circle_id ?? null}
    />
  );
}
