import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { dateFmt } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trash2, Shield, Mail, Phone, Plus, Pencil, Search, Filter, ArrowUpDown, ChevronLeft, ChevronRight, UserCheck, Bike, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/admin/users")({
  ssr: false,
  component: AdminUsers,
});

type CategoryTab = "customer" | "admin" | "delivery_boy";

const isDummyEmail = (email?: string | null) => {
  if (!email) return true;
  const e = email.trim().toLowerCase();
  return e.endsWith("@customer.jrgchicken.in") || e.endsWith("@placeholder.com");
};

function getRelativeTimeString(dateString?: string): { isNew: boolean; label: string } {
  if (!dateString) return { isNew: false, label: "" };
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  const isNew = diffHours <= 48; // Registered in the last 48 hours

  if (diffMs < 60 * 1000) {
    return { isNew: true, label: "Just now" };
  } else if (diffMs < 60 * 60 * 1000) {
    const mins = Math.floor(diffMs / (60 * 1000));
    return { isNew, label: `${mins} min${mins > 1 ? "s" : ""} ago` };
  } else if (diffHours < 24) {
    const hrs = Math.floor(diffHours);
    return { isNew, label: `${hrs} hour${hrs > 1 ? "s" : ""} ago` };
  } else if (diffHours < 48) {
    return { isNew: true, label: "Yesterday" };
  }
  return { isNew: false, label: dateFmt(dateString) };
}

function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<CategoryTab>("customer");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [orderFilter, setOrderFilter] = useState<"all" | "has_orders" | "no_orders" | "recent">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const [addingUserRole, setAddingUserRole] = useState<CategoryTab | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ title: string; desc: string; confirmText?: string; isDestructive?: boolean; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const { user: me } = useAuth();

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await apiClient.admin.getUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error("Failed to load user list");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Compute category counts from real user data
  const counts = useMemo(() => {
    const customerCount = users.filter((u) => u.role === "customer" || !u.role).length;
    const adminCount = users.filter((u) => u.role === "admin").length;
    const deliveryCount = users.filter((u) => u.role === "delivery_boy").length;
    return { customer: customerCount, admin: adminCount, delivery_boy: deliveryCount };
  }, [users]);

  // Filter & Search users for active category
  const filteredUsers = useMemo(() => {
    let list = users.filter((u) => {
      if (activeTab === "customer") return u.role === "customer" || !u.role;
      return u.role === activeTab;
    });

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((u) => {
        const name = (u.full_name || "").toLowerCase();
        const email = (u.email || "").toLowerCase();
        const phone = (u.phone || "").toLowerCase();
        return name.includes(q) || email.includes(q) || phone.includes(q);
      });
    }

    // Secondary filters
    if (orderFilter === "has_orders") {
      list = list.filter((u) => (u.orders_count || 0) > 0);
    } else if (orderFilter === "no_orders") {
      list = list.filter((u) => (u.orders_count || 0) === 0);
    } else if (orderFilter === "recent") {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      list = list.filter((u) => new Date(u.created_at || 0).getTime() >= sevenDaysAgo);
    }

    // Sort order
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      return sortOrder === "newest" ? timeB - timeA : timeA - timeB;
    });

    return list;
  }, [users, activeTab, searchQuery, orderFilter, sortOrder]);

  // Reset to page 1 when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery, orderFilter, sortOrder]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1;
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  const handleDelete = (u: any) => {
    const name = u.full_name || u.email || "this user";
    const isSelf = me?.id === u.id;

    if (isSelf) {
      return toast.error("You cannot delete your own active administrator account.");
    }

    setConfirmAction({
      title: "Delete User Account?",
      desc: `Are you sure you want to delete ${name}? This action cannot be undone.`,
      confirmText: "Delete User",
      isDestructive: true,
      run: async () => {
        try {
          await apiClient.admin.deleteUser(u.id);
          toast.success("User account deleted successfully");
          loadUsers();
        } catch (e: any) {
          toast.error(e?.message || "Failed to delete user");
        }
      },
    });
  };

  const handleCreateUser = async (data: { full_name: string; phone: string; email: string; password?: string; role: string }) => {
    try {
      const email = data.email || `${data.phone}@customer.jrgchicken.in`;
      await apiClient.auth.register({
        email,
        password: data.password || "password123",
        full_name: data.full_name,
        phone: data.phone,
      });

      // Update role if created as Admin or Delivery Boy
      if (data.role !== "customer") {
        const usersList = await apiClient.admin.getUsers();
        const created = usersList.find((u: any) => u.phone === data.phone || u.email === email);
        if (created) {
          await apiClient.admin.updateUserRole(created.id, data.role);
        }
      }

      toast.success(`User ${data.full_name} created successfully!`);
      setAddingUserRole(null);
      loadUsers();
    } catch (e: any) {
      toast.error(e?.message || "Failed to create user");
    }
  };

  const handleSaveEditUser = async (data: { full_name: string; phone: string; email: string; role: string }) => {
    if (!editingUser) return;
    try {
      await apiClient.admin.updateUser(editingUser.id, data);
      toast.success(`User updated successfully!`);
      setEditingUser(null);
      loadUsers();
    } catch (e: any) {
      toast.error(e?.message || "Failed to update user");
    }
  };

  const searchPlaceholder =
    activeTab === "customer"
      ? "Search customers by name, mobile, email..."
      : activeTab === "admin"
      ? "Search admins by name, mobile, email..."
      : "Search delivery boys by name, mobile...";

  const addBtnLabel =
    activeTab === "customer"
      ? "+ Add Customer"
      : activeTab === "admin"
      ? "+ Add Admin"
      : "+ Add Delivery Boy";

  return (
    <div className="space-y-6 pb-28 md:pb-12 max-w-6xl mx-auto px-1 sm:px-2">
      {/* HEADER */}
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl text-foreground tracking-tight">USERS</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Manage user accounts by category. New users appear at the top.
        </p>
      </div>

      {/* CATEGORY TABS (Customers, Admin, Delivery Boys) */}
      <div className="flex p-1.5 bg-card border border-border/70 rounded-2xl shadow-xs gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("customer")}
          className={`flex-1 min-w-[110px] py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all duration-200 ${
            activeTab === "customer"
              ? "bg-primary text-primary-foreground shadow-md scale-[1.01]"
              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
          }`}
        >
          <User className="h-4 w-4 shrink-0" />
          <span>Customers ({counts.customer})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("admin")}
          className={`flex-1 min-w-[110px] py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all duration-200 ${
            activeTab === "admin"
              ? "bg-primary text-primary-foreground shadow-md scale-[1.01]"
              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
          }`}
        >
          <Shield className="h-4 w-4 shrink-0" />
          <span>Admin ({counts.admin})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("delivery_boy")}
          className={`flex-1 min-w-[110px] py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all duration-200 ${
            activeTab === "delivery_boy"
              ? "bg-primary text-primary-foreground shadow-md scale-[1.01]"
              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
          }`}
        >
          <Bike className="h-4 w-4 shrink-0" />
          <span>Delivery Boys ({counts.delivery_boy})</span>
        </button>
      </div>

      {/* CONTROLS BAR: SEARCH, FILTER, SORT, ADD BUTTON */}
      <div className="grid gap-3 sm:flex sm:items-center sm:justify-between">
        {/* Search Field */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-10 h-11 rounded-2xl border-border/80 bg-card text-xs sm:text-sm shadow-xs focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Filters, Sort & Category-Aware Add Button */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Order / Date Filter */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={orderFilter}
              onChange={(e: any) => setOrderFilter(e.target.value)}
              className="w-full h-11 appearance-none rounded-2xl border border-border/80 bg-card pl-3.5 pr-8 text-xs font-semibold text-foreground shadow-xs focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="all">Filter: All</option>
              <option value="has_orders">Has Orders</option>
              <option value="no_orders">No Orders</option>
              <option value="recent">Joined Recently</option>
            </select>
            <Filter className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          </div>

          {/* Sort Dropdown */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={sortOrder}
              onChange={(e: any) => setSortOrder(e.target.value)}
              className="w-full h-11 appearance-none rounded-2xl border border-border/80 bg-card pl-3.5 pr-8 text-xs font-semibold text-foreground shadow-xs focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
            <ArrowUpDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          </div>

          {/* Add Category Button */}
          <Button
            onClick={() => setAddingUserRole(activeTab)}
            className="h-11 px-4 bg-hero text-xs sm:text-sm font-bold text-white shadow-elegant rounded-2xl transition-transform active:scale-95 whitespace-nowrap"
          >
            <Plus className="mr-1.5 h-4 w-4" /> {addBtnLabel}
          </Button>
        </div>
      </div>

      {/* CATEGORY TITLE & SUMMARY */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-sm sm:text-base font-bold text-foreground capitalize flex items-center gap-2">
          <span>
            {activeTab === "customer" ? "Customers" : activeTab === "admin" ? "Admins" : "Delivery Boys"} ({filteredUsers.length})
          </span>
          {sortOrder === "newest" && (
            <span className="text-[10px] font-semibold text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
              Newest First
            </span>
          )}
        </h2>
        {filteredUsers.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>
        )}
      </div>

      {/* LOADING STATE */}
      {loading && (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-3xl border border-border/50 bg-card/60 p-5 animate-pulse space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-secondary" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-1/2 rounded bg-secondary" />
                  <div className="h-3 w-1/3 rounded bg-secondary" />
                </div>
              </div>
              <div className="h-10 rounded-xl bg-secondary/50" />
            </div>
          ))}
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredUsers.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <User className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-foreground">
            No {activeTab === "customer" ? "customers" : activeTab === "admin" ? "admins" : "delivery boys"} found
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {searchQuery
              ? "Try adjusting your search query or clear the filter to see more users."
              : `There are currently no registered ${activeTab === "customer" ? "customers" : activeTab === "admin" ? "admins" : "delivery boys"} in the database.`}
          </p>
          <Button onClick={() => setAddingUserRole(activeTab)} className="bg-hero shadow-elegant text-xs font-bold rounded-xl mt-2">
            <Plus className="mr-1.5 h-4 w-4" /> {addBtnLabel}
          </Button>
        </div>
      )}

      {/* USER CARDS LIST (Mobile & Desktop Responsive Grid) */}
      {!loading && filteredUsers.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
          {paginatedUsers.map((u, index) => {
            const isAdmin = u.role === "admin";
            const isDeliveryBoy = u.role === "delivery_boy";
            const isSelf = me?.id === u.id;
            const initial = (u.full_name || u.email || "C")[0].toUpperCase();

            // Calculate registration freshness
            const timeInfo = getRelativeTimeString(u.created_at);
            // Highlight newest registered user or users created in last 48 hours
            const showNewBadge = timeInfo.isNew || (currentPage === 1 && index === 0 && sortOrder === "newest");

            return (
              <div
                key={u.id}
                className={`rounded-3xl border bg-card p-5 shadow-sm space-y-3.5 transition-all duration-200 hover:shadow-md ${
                  showNewBadge ? "border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10" : "border-border/70"
                }`}
              >
                {/* USER TOP ROW: AVATAR, NAME, NEW BADGE & ROLE */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-hero text-white text-lg font-bold shadow-sm">
                      {initial}
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-base text-foreground truncate">{u.full_name || "Customer"}</h3>
                        {showNewBadge && (
                          <span className="rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase">
                            NEW
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <span>Joined: {dateFmt(u.created_at)}</span>
                        {timeInfo.label && <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">({timeInfo.label})</span>}
                      </p>
                    </div>
                  </div>

                  {/* ROLE BADGE */}
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 border ${
                      isAdmin
                        ? "bg-primary/10 text-primary border-primary/20"
                        : isDeliveryBoy
                        ? "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300"
                        : "bg-secondary text-muted-foreground border-border/50"
                    }`}
                  >
                    {isAdmin ? "🛡️ Admin" : isDeliveryBoy ? "🚴 Delivery Boy" : "👤 Customer"}
                  </span>
                </div>

                {/* CONTACT DETAILS */}
                <div className="space-y-1 text-xs text-muted-foreground bg-secondary/30 rounded-2xl p-3">
                  {!isDummyEmail(u.email) && u.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                      <span className="truncate text-foreground font-medium">{u.email}</span>
                    </div>
                  )}
                  {u.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                      <span className="text-foreground font-medium">{u.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1 border-t border-border/40 text-xs">
                    <span className="text-muted-foreground">Total Orders:</span>
                    <strong className="text-foreground font-bold">{u.orders_count ?? 0}</strong>
                  </div>
                </div>

                {/* BOTTOM ACTION BUTTONS */}
                <div className="flex items-center justify-between pt-1 gap-2">
                  <span className="text-[11px] text-muted-foreground font-medium truncate">
                    ID: {u.id.substring(0, 8)}...
                  </span>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingUser(u)}
                      className="h-9 px-3 text-xs font-bold rounded-xl border-border hover:bg-secondary"
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf}
                      onClick={() => handleDelete(u)}
                      className="h-9 px-3 text-xs font-bold text-destructive hover:bg-rose-50 rounded-xl border-destructive/20 disabled:opacity-50"
                      title={isSelf ? "Cannot delete active session account" : "Delete User"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PAGINATION FOOTER */}
      {!loading && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/60">
          <p className="text-xs text-muted-foreground">
            Showing <strong className="text-foreground">{(currentPage - 1) * pageSize + 1}</strong> to{" "}
            <strong className="text-foreground">{Math.min(currentPage * pageSize, filteredUsers.length)}</strong> of{" "}
            <strong className="text-foreground">{filteredUsers.length}</strong> {activeTab}s
          </p>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 p-0 rounded-xl"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <Button
                key={pageNum}
                size="sm"
                variant={currentPage === pageNum ? "default" : "outline"}
                onClick={() => setCurrentPage(pageNum)}
                className={`h-8 w-8 p-0 rounded-xl text-xs font-bold ${
                  currentPage === pageNum ? "bg-hero text-white" : ""
                }`}
              >
                {pageNum}
              </Button>
            ))}

            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 p-0 rounded-xl"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* ADD USER MODAL */}
      <Dialog open={!!addingUserRole} onOpenChange={(v) => !v && setAddingUserRole(null)}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display font-bold text-lg">
              Add New {addingUserRole === "admin" ? "Admin" : addingUserRole === "delivery_boy" ? "Delivery Boy" : "Customer"} Account
            </DialogTitle>
          </DialogHeader>
          {addingUserRole && (
            <AddUserForm defaultRole={addingUserRole} onSave={handleCreateUser} onCancel={() => setAddingUserRole(null)} />
          )}
        </DialogContent>
      </Dialog>

      {/* EDIT USER MODAL */}
      <Dialog open={!!editingUser} onOpenChange={(v) => !v && setEditingUser(null)}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display font-bold text-lg">Edit User Profile & Role</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <EditUserModal user={editingUser} onSave={handleSaveEditUser} onCancel={() => setEditingUser(null)} />
          )}
        </DialogContent>
      </Dialog>

      {/* CONFIRM ACTION DIALOG */}
      <Dialog open={!!confirmAction} onOpenChange={(v) => !v && !busy && setConfirmAction(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold font-display">{confirmAction?.title}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground leading-relaxed">{confirmAction?.desc}</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setConfirmAction(null)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button
              disabled={busy}
              className={`rounded-xl text-xs font-bold ${
                confirmAction?.isDestructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-hero text-white"
              }`}
              onClick={async () => {
                if (!confirmAction) return;
                setBusy(true);
                await confirmAction.run();
                setBusy(false);
                setConfirmAction(null);
              }}
            >
              {busy ? "Working…" : confirmAction?.confirmText || "Confirm"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddUserForm({ defaultRole, onSave, onCancel }: { defaultRole: CategoryTab; onSave: (d: any) => void; onCancel: () => void }) {
  const [full_name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<CategoryTab>(defaultRole);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ full_name, phone, email, password, role });
      }}
      className="space-y-3 pt-2"
    >
      <div>
        <Label htmlFor="au-name" className="text-xs text-muted-foreground font-medium">Full Name *</Label>
        <Input id="au-name" required value={full_name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ramesh Kumar" className="mt-1 h-10 rounded-xl text-sm" />
      </div>
      <div>
        <Label htmlFor="au-phone" className="text-xs text-muted-foreground font-medium">Mobile Number *</Label>
        <Input
          id="au-phone"
          required
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="10-digit mobile number"
          maxLength={10}
          className="mt-1 h-10 rounded-xl text-sm"
        />
      </div>
      <div>
        <Label htmlFor="au-email" className="text-xs text-muted-foreground font-medium">Email Address (Optional)</Label>
        <Input id="au-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className="mt-1 h-10 rounded-xl text-sm" />
      </div>
      <div>
        <Label htmlFor="au-pass" className="text-xs text-muted-foreground font-medium">Password *</Label>
        <Input
          id="au-pass"
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Initial account password"
          className="mt-1 h-10 rounded-xl text-sm"
        />
      </div>
      <div>
        <Label htmlFor="au-role" className="text-xs text-muted-foreground font-medium">Assign Role</Label>
        <select
          id="au-role"
          value={role}
          onChange={(e: any) => setRole(e.target.value)}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold text-foreground h-10"
        >
          <option value="customer">Customer 👤</option>
          <option value="admin">Admin 🛡️</option>
          <option value="delivery_boy">Delivery Boy 🚴</option>
        </select>
      </div>
      <div className="flex justify-end gap-2 pt-3">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl text-xs">
          Cancel
        </Button>
        <Button type="submit" className="bg-hero shadow-elegant rounded-xl text-xs font-bold text-white">
          Create Account
        </Button>
      </div>
    </form>
  );
}

function EditUserModal({ user, onSave, onCancel }: { user: any; onSave: (d: any) => void; onCancel: () => void }) {
  const [full_name, setName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [email, setEmail] = useState(user?.email && !user.email.endsWith("@customer.jrgchicken.in") ? user.email : "");
  const [role, setRole] = useState(user?.role || "customer");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ full_name, phone, email, role });
      }}
      className="space-y-3 pt-2"
    >
      <div>
        <Label htmlFor="eu-name" className="text-xs text-muted-foreground font-medium">Full Name</Label>
        <Input id="eu-name" required value={full_name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="mt-1 h-10 rounded-xl text-sm" />
      </div>
      <div>
        <Label htmlFor="eu-phone" className="text-xs text-muted-foreground font-medium">Mobile Phone</Label>
        <Input id="eu-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" maxLength={10} className="mt-1 h-10 rounded-xl text-sm" />
      </div>
      <div>
        <Label htmlFor="eu-email" className="text-xs text-muted-foreground font-medium">Email Address</Label>
        <Input id="eu-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className="mt-1 h-10 rounded-xl text-sm" />
      </div>
      <div>
        <Label htmlFor="eu-role" className="text-xs text-muted-foreground font-medium">User Role & Access Category</Label>
        <select
          id="eu-role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-semibold text-foreground h-10"
        >
          <option value="customer">Customer 👤</option>
          <option value="admin">Admin 🛡️</option>
          <option value="delivery_boy">Delivery Boy 🚴</option>
        </select>
        <p className="text-[11px] text-muted-foreground mt-1">
          Changing the role automatically moves this account to the corresponding category tab.
        </p>
      </div>
      <div className="flex justify-end gap-2 pt-3">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl text-xs">
          Cancel
        </Button>
        <Button type="submit" className="bg-hero shadow-elegant rounded-xl text-xs font-bold text-white">
          Save Changes
        </Button>
      </div>
    </form>
  );
}
