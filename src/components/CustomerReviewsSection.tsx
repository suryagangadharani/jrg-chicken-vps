import { useState, useEffect, useCallback } from "react";
import { Star, MessageSquare, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { realtime } from "@/lib/realtime";
import { Button } from "@/components/ui/button";

interface ReviewSummary {
  totalReviews: number;
  averageRating: number;
  counts: Record<number, number>;
  percentages: Record<number, number>;
}

interface ReviewItem {
  id: string;
  rating: number;
  review_text?: string;
  created_at: string;
}

export function CustomerReviewsSection() {
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [showAllModalOpen, setShowAllModalOpen] = useState<boolean>(false);

  const fetchReviews = useCallback(async () => {
    try {
      const data = await apiClient.reviews.getPublicReviews();
      setSummary(data.summary);
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
    } catch {
      setSummary(null);
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReviews();

    const unsubscribe = realtime.subscribe("DATA_CHANGED", (payload) => {
      if (payload?.entity === "reviews") {
        fetchReviews();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [fetchReviews]);

  if (loading) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 border-t border-border/60">
        <div className="h-48 animate-pulse rounded-2xl bg-secondary/50" />
      </section>
    );
  }

  const totalReviews = summary?.totalReviews || 0;
  const averageRating = summary?.averageRating || 0;
  const counts = summary?.counts || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const percentages = summary?.percentages || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  const displayedReviews = reviews.slice(0, 4);
  const hasMore = reviews.length > 4;

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 border-t border-border/60">
      <div className="mb-6 flex flex-col items-start gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold md:text-3xl text-foreground">Customer Reviews</h2>
          <p className="text-sm text-muted-foreground">What our customers say about our fresh chicken</p>
        </div>
      </div>

      {totalReviews === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <p className="mt-2 text-sm font-medium text-muted-foreground">No reviews yet</p>
          <p className="text-xs text-muted-foreground/80 mt-1">
            Be the first to leave a review after placing an order!
          </p>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Review Summary & Star Distribution Bars */}
          <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-6 shadow-card h-fit">
            <div className="text-center">
              <div className="font-display text-4xl font-extrabold text-foreground">{averageRating}</div>
              <div className="mt-1 flex justify-center items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-5 w-5 ${
                      star <= Math.round(averageRating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/30"
                    }`}
                  />
                ))}
              </div>
              <div className="mt-1.5 text-xs text-muted-foreground font-medium">
                Based on {totalReviews.toLocaleString()} {totalReviews === 1 ? "review" : "reviews"}
              </div>
            </div>

            {/* Star Distribution */}
            <div className="mt-6 space-y-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const pct = percentages[star] || 0;
                const cnt = counts[star] || 0;
                return (
                  <div key={star} className="flex items-center gap-3 text-xs">
                    <span className="w-3 font-semibold text-muted-foreground">{star}</span>
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />
                    <div className="h-2 flex-1 rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">{cnt}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Cards List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {displayedReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-card hover:shadow-md transition-shadow"
                >
                  <div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-4 w-4 ${
                            star <= rev.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                          }`}
                        />
                      ))}
                    </div>
                    {rev.review_text ? (
                      <p className="mt-3 text-sm text-foreground leading-relaxed">&ldquo;{rev.review_text}&rdquo;</p>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground italic">Rating submitted without text.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="mt-4 text-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAllModalOpen(true)}
                  className="rounded-xl font-bold border-primary/30 text-primary hover:bg-primary/5 px-6"
                >
                  Show All Reviews ({totalReviews})
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Show All Reviews Modal (Mobile Friendly & Anonymous) */}
      {showAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative flex flex-col w-full max-w-2xl max-h-[85vh] rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-border p-4 bg-card">
              <div>
                <h3 className="font-display text-lg font-bold text-foreground">Customer Reviews</h3>
                <p className="text-xs text-muted-foreground">
                  ★ {averageRating} rating from {totalReviews} reviews
                </p>
              </div>
              <button
                onClick={() => setShowAllModalOpen(false)}
                className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-border/80 bg-secondary/20 p-4">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <= rev.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                        }`}
                      />
                    ))}
                  </div>
                  {rev.review_text ? (
                    <p className="mt-2 text-sm text-foreground leading-relaxed">&ldquo;{rev.review_text}&rdquo;</p>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground italic">Rating submitted without text.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
