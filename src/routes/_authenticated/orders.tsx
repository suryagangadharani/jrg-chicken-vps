import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/lib/cart-context";
import { apiClient } from "@/lib/api-client";
import { realtime } from "@/lib/realtime";
import { useRealtimeOrders } from "@/hooks/useRealtimeOrders";
import { inr, dateFmt, statusLabel, statusColor } from "@/lib/format";
import { Package, Star, RotateCcw, Edit2 } from "lucide-react";
import { getItemCategory } from "@/lib/order-utils";
import { Button } from "@/components/ui/button";
import { RateOrderModal } from "@/components/RateOrderModal";
import { toast } from "sonner";

const STEPS = ["placed", "confirmed", "preparing", "out_for_delivery", "delivered"];

export const Route = createFileRoute("/_authenticated/orders")({
  head: () => ({ meta: [{ title: "My Orders — JRG Chicken" }] }),
  component: OrdersPage,
});

function OrdersPage() {
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [myReviews, setMyReviews] = useState<any[]>([]);
  const [rateOrderModal, setRateOrderModal] = useState<{ open: boolean; order: any | null; existingReview?: any | null }>({
    open: false,
    order: null,
    existingReview: null,
  });

  useRealtimeOrders();

  const loadData = async () => {
    if (!user) return;
    try {
      const [ordersData, reviewsData] = await Promise.all([
        apiClient.orders.getMyOrders(),
        apiClient.reviews.getMyReviews().catch(() => []),
      ]);
      setOrders(Array.isArray(ordersData) ? ordersData : []);
      setMyReviews(Array.isArray(reviewsData) ? reviewsData : []);
    } catch {}
  };

  useEffect(() => {
    if (!user) return;
    loadData();

    const unsubOrder = realtime.subscribe("ORDER_UPDATED", (updatedOrder) => {
      if (updatedOrder && updatedOrder.user_id === user.id) {
        loadData();
      }
    });

    const unsubData = realtime.subscribe("DATA_CHANGED", (payload) => {
      if (payload?.entity === "reviews") {
        loadData();
      }
    });

    return () => {
      unsubOrder();
      unsubData();
    };
  }, [user?.id]);

  const handleOrderAgain = async (order: any) => {
    try {
      const products = await apiClient.products.getAll();
      const orderItems = Array.isArray(order.items) ? order.items : [];

      let addedCount = 0;
      let skippedCount = 0;

      for (const item of orderItems) {
        const matchedProd = products.find(
          (p: any) =>
            (item.product_id && p.id === item.product_id) ||
            (item.slug && p.slug === item.slug) ||
            p.name?.toLowerCase() === item.name?.toLowerCase()
        );

        if (!matchedProd || matchedProd.in_stock === false) {
          toast.error(`"${item.name}" is currently unavailable or out of stock and was skipped.`);
          skippedCount++;
        } else {
          cart.add(
            {
              product_id: matchedProd.id,
              name: matchedProd.name,
              slug: matchedProd.slug,
              price_per_kg: Number(matchedProd.price_per_kg),
              image: (matchedProd.images && matchedProd.images[0]) || null,
              category_id: matchedProd.category_id,
              category_name: matchedProd.category_name,
            },
            item.qty_kg || 1
          );
          addedCount++;
        }
      }

      if (addedCount > 0) {
        toast.success(`${addedCount} item(s) added to cart. Please review your order below.`);
        navigate({ to: "/cart" });
      } else if (skippedCount > 0) {
        toast.error("None of the items from this previous order are currently available.");
      }
    } catch (err: any) {
      toast.error("Failed to re-order items. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <h1 className="font-display text-3xl font-bold">My Orders</h1>
        {orders.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed p-12 text-center">
            <Package className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 font-semibold">No orders yet</p>
            <Link to="/products" className="mt-3 inline-block text-sm text-primary hover:underline">
              Start shopping →
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {orders.map((o) => {
              const stepIdx = STEPS.indexOf(o.status);
              const cancelled = o.status === "cancelled";
              const isDelivered = o.status === "delivered";
              const review = myReviews.find((r) => r.order_id === o.id);

              return (
                <div key={o.id} className="rounded-2xl border border-border bg-card p-5 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-muted-foreground">{dateFmt(o.created_at)}</div>
                      <div className="font-bold">{o.order_number}</div>
                    </div>
                    <div className="text-right">
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusColor[o.status] || ""}`}>
                        {statusLabel[o.status]}
                      </span>
                      <div className="mt-1 text-lg font-bold text-primary">{inr(o.total)}</div>
                    </div>
                  </div>

                  {!cancelled && (
                    <div className="mt-4 flex items-center gap-1">
                      {STEPS.map((s, i) => (
                        <div key={s} className="flex flex-1 items-center">
                          <div className={`h-2 flex-1 rounded-full ${i <= stepIdx ? "bg-primary" : "bg-secondary"}`} />
                          {i < STEPS.length - 1 && <div className="w-1" />}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-1 grid grid-cols-5 text-[10px] text-muted-foreground sm:text-xs">
                    {STEPS.map((s, i) => (
                      <div key={s} className={`text-center ${i <= stepIdx && !cancelled ? "font-semibold text-primary" : ""}`}>
                        {statusLabel[s]}
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 rounded-xl border border-border bg-secondary/20 p-3 text-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Items</div>
                    <ul className="mt-2 space-y-2">
                      {(Array.isArray(o.items) ? o.items : []).map((i: any, idx: number) => (
                        <li key={idx} className="flex items-start justify-between gap-3 border-b border-border/40 pb-2.5 last:border-0 last:pb-0">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="font-bold text-foreground text-sm leading-tight">{i.name}</div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {getItemCategory(i) && (
                                <span className="inline-flex items-center rounded-md bg-primary/10 border border-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                                  {getItemCategory(i)}
                                </span>
                              )}
                              <span className="text-muted-foreground font-medium">× {i.qty_kg} kg</span>
                            </div>
                          </div>
                          <span className="font-bold text-sm text-foreground">{inr((i.price || 0) * (i.qty_kg || 1))}</span>
                        </li>
                      ))}
                    </ul>
                    {o.cutting_instructions && (
                      <div className="mt-2 rounded-lg bg-primary/5 p-2 text-xs">
                        <span className="font-semibold">✂ Cutting:</span> {o.cutting_instructions}
                      </div>
                    )}
                    {o.promo_code && Number(o.discount) > 0 && (
                      <div className="mt-2 text-xs text-success">
                        <span className="font-semibold">🏷 Promo {o.promo_code}:</span> −{inr(o.discount)}
                      </div>
                    )}
                    <div className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                      Delivering to: {o.address_line1}
                      {o.address_line2 ? `, ${o.address_line2}` : ""}, {o.city} - {o.pincode}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Payment: {o.payment_method === "cod" ? "Cash on Delivery" : "Online"}
                    </div>

                    {/* REVIEW DISPLAY SECTION */}
                    {isDelivered && review && (
                      <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/30 p-3 text-xs">
                        <div className="flex items-center justify-between font-semibold text-amber-950 dark:text-amber-300">
                          <span className="flex items-center gap-1">
                            <span>Your Rating</span>
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">({review.rating}★)</span>
                          </span>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`h-3.5 w-3.5 ${
                                  star <= review.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        {review.review_text && (
                          <p className="mt-1 text-muted-foreground italic">&ldquo;{review.review_text}&rdquo;</p>
                        )}
                      </div>
                    )}

                    {/* ACTION BUTTONS: Rate Order, Edit Review & Order Again */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <div className="flex items-center gap-2">
                        {isDelivered && !review && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRateOrderModal({ open: true, order: o, existingReview: null })}
                            className="gap-1.5 font-bold border-amber-400/50 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-400 text-xs rounded-xl"
                          >
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> Rate Order
                          </Button>
                        )}

                        {isDelivered && review && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRateOrderModal({ open: true, order: o, existingReview: review })}
                            className="gap-1.5 font-bold border-border bg-background text-foreground hover:bg-secondary text-xs rounded-xl"
                          >
                            <Edit2 className="h-3.5 w-3.5 text-primary" /> Edit Review
                          </Button>
                        )}
                      </div>

                      {(isDelivered || o.status === "confirmed" || o.status === "placed") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOrderAgain(o)}
                          className="gap-1.5 font-bold border-primary/40 text-primary hover:bg-primary/10 text-xs rounded-xl ml-auto"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Order Again
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Rate Order / Edit Review Modal */}
      {rateOrderModal.order && (
        <RateOrderModal
          isOpen={rateOrderModal.open}
          orderId={rateOrderModal.order.id}
          orderNumber={rateOrderModal.order.order_number}
          existingReview={rateOrderModal.existingReview}
          onClose={() => setRateOrderModal({ open: false, order: null, existingReview: null })}
          onSuccess={loadData}
        />
      )}

      <Footer />
    </div>
  );
}
