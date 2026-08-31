import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { Star, MessageSquare, User, Phone, Mail, Package, Calendar, Trash2, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { realtime } from "@/lib/realtime";
import { dateFmt } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/reviews")({
  ssr: false,
  component: AdminReviewsPage,
});

function AdminReviewsPage() {
  const [filter, setFilter] = useState<string>("all");
  const [summary, setSummary] = useState<any>({
    totalReviews: 0,
    averageRating: 0,
    counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const loadReviews = useCallback(async (starFilter: string) => {
    setLoading(true);
    try {
      const res = await apiClient.reviews.getAdminReviews(starFilter);
      setSummary(res.summary);
      setReviews(Array.isArray(res.reviews) ? res.reviews : []);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews(filter);

    const unsubscribe = realtime.subscribe("DATA_CHANGED", (payload) => {
      if (payload?.entity === "reviews") {
        loadReviews(filter);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [filter, loadReviews]);

  const handleDeleteReview = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await apiClient.reviews.deleteReview(deleteTarget.id);
      toast.success("Review deleted successfully.");
      setDeleteTarget(null);
      loadReviews(filter);
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete review.");
    } finally {
      setDeleting(false);
    }
  };

  const counts = summary?.counts || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground md:text-3xl">Reviews Management</h1>
          <p className="text-sm text-muted-foreground">View and monitor all customer ratings and feedback</p>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card text-center">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total</div>
          <div className="mt-1 font-display text-2xl font-bold text-foreground">
            {summary?.totalReviews || 0}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-card text-center">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Average</div>
          <div className="mt-1 flex items-center justify-center gap-1 font-display text-2xl font-bold text-amber-500">
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
            {summary?.averageRating || 0}
          </div>
        </div>

        {[5, 4, 3, 2, 1].map((star) => (
          <div
            key={star}
            onClick={() => setFilter(String(star))}
            className={`cursor-pointer rounded-2xl border p-4 shadow-card text-center transition-all ${
              filter === String(star)
                ? "border-primary bg-primary/5 font-bold"
                : "border-border bg-card hover:bg-secondary/40"
            }`}
          >
            <div className="flex items-center justify-center gap-1 text-xs font-semibold text-muted-foreground">
              <span>{star}</span> <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            </div>
            <div className="mt-1 font-display text-xl font-bold text-foreground">{counts[star] || 0}</div>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <Button
          variant={filter === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("all")}
          className="rounded-xl text-xs font-bold"
        >
          All ({summary?.totalReviews || 0})
        </Button>
        {[5, 4, 3, 2, 1].map((star) => (
          <Button
            key={star}
            variant={filter === String(star) ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(String(star))}
            className="rounded-xl text-xs font-bold gap-1"
          >
            <span>{star} Star</span>
            <span className="text-[10px] opacity-80">({counts[star] || 0})</span>
          </Button>
        ))}
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-secondary/50" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <MessageSquare className="mx-auto h-10 w-10 text-muted-foreground/60" />
          <p className="mt-3 font-semibold text-foreground">No reviews found</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {filter !== "all" ? `There are no ${filter}-star reviews yet.` : "No reviews submitted yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => {
            const items = Array.isArray(rev.items) ? rev.items : [];
            return (
              <div key={rev.id} className="rounded-2xl border border-border bg-card p-5 shadow-card space-y-4">
                {/* Header: Customer Details & Rating */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-3 text-sm font-bold text-foreground">
                      <span className="flex items-center gap-1.5 text-primary">
                        <User className="h-4 w-4" /> {rev.customer_name || "Guest Customer"}
                      </span>
                      {rev.customer_phone && (
                        <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                          <Phone className="h-3 w-3" /> {rev.customer_phone}
                        </span>
                      )}
                      {rev.customer_email && (
                        <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                          <Mail className="h-3 w-3" /> {rev.customer_email}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">Order: #{rev.order_number || "N/A"}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {dateFmt(rev.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-300">
                      <span>{rev.rating}</span>
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteTarget(rev)}
                      className="h-8 gap-1 rounded-xl text-xs font-semibold text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </div>

                {/* Review Text */}
                {rev.review_text ? (
                  <div className="rounded-xl bg-secondary/30 p-3 text-sm italic text-foreground">
                    &ldquo;{rev.review_text}&rdquo;
                  </div>
                ) : (
                  <div className="text-xs italic text-muted-foreground">Customer submitted rating without review text.</div>
                )}

                {/* Items Ordered Info */}
                {items.length > 0 && (
                  <div className="text-xs text-muted-foreground border-t border-border/40 pt-2">
                    <span className="font-semibold flex items-center gap-1 mb-1 text-foreground">
                      <Package className="h-3.5 w-3.5" /> Items Ordered:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {items.map((it: any, idx: number) => (
                        <span key={idx} className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {it.name} ({it.qty_kg} kg)
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-destructive/10 text-destructive">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-lg text-foreground">Delete this review?</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                This review will be permanently removed from customer orders, home page stats, and admin lists.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={handleDeleteReview}
                className="flex-1 rounded-xl"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete Review"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
