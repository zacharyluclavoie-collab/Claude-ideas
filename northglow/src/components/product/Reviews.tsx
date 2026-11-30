import { getReviews } from "@/lib/reviews";
import { ReviewsClient } from "./ReviewsClient";

export async function Reviews() {
  const summary = await getReviews();
  return <ReviewsClient summary={summary} />;
}
