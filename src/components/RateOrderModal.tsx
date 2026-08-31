import { useState } from "react";
import { Star, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

interface RateOrderModalProps {
  orderId: string;
  orderNumber: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function RateOrderModal({ orderId, orderNumber, isOpen, onClose, onSuccess }: RateOrderModalProps) {
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      toast.error("Please select a rating of 1 to 5 stars.");
      return;
    }

    setLoading(true);
    try {
      await apiClient.reviews.submitReview({
        order_id: orderId,
        rating,
        review_text: reviewText.trim() || undefined,
      });
      toast.success("Thank you for your review!");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit review. Please try again.");
    } finally {
      setLoading(false);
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
          <h2 className="font-display text-xl font-bold text-foreground">Rate your order</h2>
          <p className="mt-1 text-xs text-muted-foreground">Order #{orderNumber}</p>
        </div>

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

          {/* Submit Button */}
          <Button
            type="submit"
            disabled={loading || rating === 0}
            className="w-full py-3 text-sm font-bold shadow-md bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
              </span>
            ) : (
              "Submit Review"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
