import { useState, useEffect } from "react";
import { Star, X, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

interface RateOrderModalProps {
  orderId: string;
  orderNumber: string;
  existingReview?: any | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function RateOrderModal({ orderId, orderNumber, existingReview, isOpen, onClose, onSuccess }: RateOrderModalProps) {
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  const isEditMode = Boolean(existingReview && existingReview.id);

  useEffect(() => {
    if (existingReview) {
      setRating(existingReview.rating || 0);
      setReviewText(existingReview.review_text || existingReview.comment || "");
    } else {
      setRating(0);
      setReviewText("");
    }
    setConfirmDelete(false);
  }, [existingReview, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      toast.error("Please select a rating of 1 to 5 stars.");
      return;
    }

    setLoading(true);
    try {
      if (isEditMode) {
        await apiClient.reviews.updateReview(existingReview.id, {
          rating,
          review_text: reviewText.trim() || undefined,
        });
        toast.success("Your review has been updated!");
      } else {
        await apiClient.reviews.submitReview({
          order_id: orderId,
          rating,
          review_text: reviewText.trim() || undefined,
        });
        toast.success("Thank you for your review!");
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Unable to save your review. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!existingReview?.id) return;
    setDeleting(true);
    try {
      await apiClient.reviews.deleteReview(existingReview.id);
      toast.success("Review deleted successfully.");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete review. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const activeStarCount = hoverRating || rating;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h2 className="font-display text-xl font-bold text-foreground">
            {isEditMode ? "Edit your review" : "Rate your order"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Order #{orderNumber}</p>
        </div>

        {confirmDelete ? (
          <div className="mt-6 text-center space-y-4">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-destructive/10 text-destructive">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-foreground">Delete your review?</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                This action will permanently delete your rating and review.
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleting}
                onClick={handleDelete}
                className="flex-1 rounded-xl"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete"}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {/* Star Selector */}
            <div className="flex flex-col items-center justify-center">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1 transition-transform active:scale-125 focus:outline-none"
                    aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                  >
                    <Star
                      className={`h-9 w-9 transition-colors ${
                        star <= activeStarCount
                          ? "fill-amber-400 text-amber-400 drop-shadow-sm"
                          : "text-muted-foreground/30 hover:text-muted-foreground/60"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-400 min-h-[1.25rem]">
                {activeStarCount === 1 && "Poor"}
                {activeStarCount === 2 && "Fair"}
                {activeStarCount === 3 && "Good"}
                {activeStarCount === 4 && "Very Good"}
                {activeStarCount === 5 && "Excellent!"}
              </div>
            </div>

            {/* Optional Review Text */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Write a review <span className="text-muted-foreground/70 font-normal">(optional)</span>
              </label>
              <textarea
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Write your review..."
                rows={3}
                className="w-full rounded-xl border border-input bg-background p-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-none"
              />
            </div>

            {/* Submit & Delete Buttons */}
            <div className="space-y-2">
              <Button
                type="submit"
                disabled={loading || rating === 0}
                className="w-full py-3 text-sm font-bold shadow-md bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                  </span>
                ) : isEditMode ? (
                  "Update Review"
                ) : (
                  "Submit Review"
                )}
              </Button>

              {isEditMode && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full text-xs text-destructive hover:bg-destructive/10 hover:text-destructive rounded-xl gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Review
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
