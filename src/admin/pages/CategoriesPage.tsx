import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderTreeIcon, PencilIcon, PlusIcon, PowerIcon } from "lucide-react";
import { listAdminCategories, updateCategory, updateSubcategory } from "@/admin/lib/api";
import type { AdminCategoryDetail, AdminSubcategoryDetail } from "@/admin/lib/types";
import { CategoryFormDialog } from "@/admin/components/CategoryFormDialog";
import { Alert } from "@/admin/components/ui/alert";
import { Badge } from "@/admin/components/ui/badge";
import { Button } from "@/admin/components/ui/button";
import { Card } from "@/admin/components/ui/card";
import { Skeleton } from "@/admin/components/ui/skeleton";
import type { ApiError } from "@/lib/api";

/** sort_order first, then A–Z — the tree's display order. */
function bySortOrder(
  a: { sort_order: number; name: string },
  b: { sort_order: number; name: string },
): number {
  return (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name);
}

/** A node whose active/inactive state is about to be toggled. */
interface ToggleTarget {
  kind: "category" | "subcategory";
  id: string;
  name: string;
  /** The state the node will have after the toggle. */
  nextActive: boolean;
}

/** Create / edit dialog state — one dialog open at a time. */
interface FormDialogState {
  mode: "create" | "edit";
  kind: "category" | "subcategory";
  initial?: { id: string; name: string; slug: string; description: string | null; sort_order: number };
  /** Parent category id — subcategory creation only. */
  parentId?: string;
}

function friendlyError(err: unknown): string {
  if (err instanceof Error) {
    const e = err as ApiError;
    if (e.status === 401) return "Your session has expired. Please sign in again.";
    if (e.status === 403) return "You do not have access to manage categories.";
    if (e.status === 0 || !e.status) return "Network error — check your connection.";
  }
  return "Request failed";
}

/** Active / inactive pill — the same pair the Products page uses. */
function ActiveBadge({ active }: { active: boolean }) {
  return active ? (
    <Badge variant="outline">Active</Badge>
  ) : (
    <Badge variant="secondary">Inactive</Badge>
  );
}

/**
 * Categories (super admin only): the category tree with its subcategories,
 * add / edit dialogs (CategoryFormDialog) and an activate / deactivate
 * toggle per node. A 409 from the toggle ("has active products") is shown
 * inside the confirm dialog and retried with confirm: true only after the
 * user accepts it.
 */
export function CategoriesPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<AdminCategoryDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [formDialog, setFormDialog] = useState<FormDialogState | null>(null);
  const [confirming, setConfirming] = useState<ToggleTarget | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  /** True once the server reported a 409 and the user accepted its message. */
  const [confirmAccepted, setConfirmAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAdminCategories();
      const list = Array.isArray(res?.categories) ? res.categories : [];
      setCategories([...list].sort(bySortOrder).map((c) => ({
        ...c,
        subcategories: [...c.subcategories].sort(bySortOrder),
      })));
    } catch (err) {
      const ae = err as ApiError;
      if (ae.status === 401) {
        navigate("/admin/login", { replace: true });
        return;
      }
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const openToggle = (target: ToggleTarget) => {
    setConfirming(target);
    setConfirmError(null);
    setConfirmAccepted(false);
  };

  const onToggle = async () => {
    if (!confirming) return;
    setBusy(true);
    setConfirmError(null);
    try {
      const body = {
        is_active: confirming.nextActive,
        ...(confirmAccepted ? { confirm: true } : {}),
      };
      if (confirming.kind === "category") {
        await updateCategory(confirming.id, body);
      } else {
        await updateSubcategory(confirming.id, body);
      }
      setSuccess(`“${confirming.name}” ${confirming.nextActive ? "activated" : "deactivated"}.`);
      setConfirming(null);
      setConfirmAccepted(false);
      await load();
    } catch (err) {
      const ae = err as ApiError;
      if (ae.status === 409 && !confirmAccepted) {
        /* First refusal: show the server's reason; the user can still confirm. */
        setConfirmAccepted(true);
        setConfirmError(ae.message || "This item still has active products.");
      } else {
        setConfirmError(friendlyError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const editCategory = (category: AdminCategoryDetail) =>
    setFormDialog({
      mode: "edit",
      kind: "category",
      initial: {
        id: String(category.id),
        name: category.name,
        slug: category.slug,
        description: category.description,
        sort_order: category.sort_order,
      },
    });

  const editSubcategory = (categoryId: string, sub: AdminSubcategoryDetail) =>
    setFormDialog({
      mode: "edit",
      kind: "subcategory",
      parentId: categoryId,
      initial: {
        id: String(sub.id),
        name: sub.name,
        slug: sub.slug,
        description: sub.description,
        sort_order: sub.sort_order,
      },
    });

  const onFormSaved = async (message: string) => {
    setSuccess(message);
    await load();
  };

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Categories</h1>
            <p className="text-sm text-muted-foreground">
              Manage the product categories and subcategories shown on the website
            </p>
          </div>
          <Button onClick={() => setFormDialog({ mode: "create", kind: "category" })}>
            <PlusIcon className="size-4" />
            Add category
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {error && (
          <Alert tone="destructive" className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </Alert>
        )}
        {success && (
          <Alert className="flex items-center justify-between gap-3">
            <span>{success}</span>
            <Button variant="outline" size="sm" onClick={() => setSuccess(null)}>
              Dismiss
            </Button>
          </Alert>
        )}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="gap-0 py-0">
                <div className="space-y-2 border-b p-4">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </Card>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <Card className="items-center py-14">
            <FolderTreeIcon className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">No categories yet</p>
            <p className="max-w-sm text-center text-sm text-muted-foreground">
              Add the first category, then add subcategories inside it.
            </p>
            <Button onClick={() => setFormDialog({ mode: "create", kind: "category" })}>
              <PlusIcon className="size-4" />
              Add category
            </Button>
          </Card>
        ) : (
          categories.map((category) => (
            <Card key={category.id} className="gap-0 py-0">
              {/* ── Category row ─────────────────────────────────── */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                    <FolderTreeIcon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium" title={category.name}>{category.name}</p>
                    <p className="truncate text-xs text-muted-foreground">/products/{category.slug}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActiveBadge active={category.is_active} />
                  <span className="text-xs text-muted-foreground">
                    {category.product_count} product{category.product_count === 1 ? "" : "s"}
                  </span>
                  <span className="text-xs text-muted-foreground" title="Display order">
                    #{category.sort_order}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => editCategory(category)}
                  >
                    <PencilIcon className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant={category.is_active ? "outline" : "default"}
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      openToggle({
                        kind: "category",
                        id: String(category.id),
                        name: category.name,
                        nextActive: !category.is_active,
                      })
                    }
                  >
                    <PowerIcon className="size-3.5" />
                    {category.is_active ? "Deactivate" : "Activate"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      setFormDialog({
                        mode: "create",
                        kind: "subcategory",
                        parentId: String(category.id),
                      })
                    }
                  >
                    <PlusIcon className="size-3.5" />
                    Add subcategory
                  </Button>
                </div>
              </div>

              {/* ── Subcategory rows ─────────────────────────────── */}
              <div className="p-4">
                {category.subcategories.length === 0 ? (
                  <p className="py-3 text-center text-sm text-muted-foreground">
                    No subcategories yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {category.subcategories.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium" title={sub.name}>{sub.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            /products/{category.slug}/{sub.slug}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <ActiveBadge active={sub.is_active} />
                          <span className="text-xs text-muted-foreground">
                            {sub.product_count} product{sub.product_count === 1 ? "" : "s"}
                          </span>
                          <span className="text-xs text-muted-foreground" title="Display order">
                            #{sub.sort_order}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => editSubcategory(String(category.id), sub)}
                          >
                            <PencilIcon className="size-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              openToggle({
                                kind: "subcategory",
                                id: String(sub.id),
                                name: sub.name,
                                nextActive: !sub.is_active,
                              })
                            }
                          >
                            <PowerIcon className="size-3.5" />
                            {sub.is_active ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ))
        )}
      </main>

      {/* ── Create / edit dialog ──────────────────────────────────── */}
      {formDialog && (
        <CategoryFormDialog
          mode={formDialog.mode}
          kind={formDialog.kind}
          initial={formDialog.initial}
          parentId={formDialog.parentId}
          onClose={() => setFormDialog(null)}
          onSaved={(saved) =>
            onFormSaved(
              formDialog.mode === "create"
                ? `“${saved.name}” added.`
                : `“${saved.name}” saved.`,
            )
          }
        />
      )}

      {/* ── Activate / deactivate confirm dialog ──────────────────── */}
      {confirming && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-toggle-title"
        >
          <div className="w-full max-w-sm rounded-lg border bg-card p-5 shadow-lg">
            <h2 id="confirm-toggle-title" className="text-base font-semibold">
              {confirming.nextActive
                ? `Activate “${confirming.name}”?`
                : `Deactivate “${confirming.name}”?`}
            </h2>
            {confirming.nextActive ? (
              <p className="mt-1 text-sm text-muted-foreground">
                It will appear in the public products menu again.
              </p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                It will disappear from the public products menu until reactivated.
              </p>
            )}
            {confirmError && (
              <Alert tone="destructive" className="mt-3">
                {confirmError}
              </Alert>
            )}
            {confirmAccepted && !confirming.nextActive && (
              <p className="mt-3 text-sm text-muted-foreground">
                Deactivate anyway? Its active products stay active but lose this menu entry.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setConfirming(null);
                  setConfirmError(null);
                  setConfirmAccepted(false);
                }}
              >
                Cancel
              </Button>
              <Button
                variant={confirming.nextActive || confirmAccepted ? "default" : "destructive"}
                size="sm"
                disabled={busy}
                onClick={() => void onToggle()}
              >
                {busy
                  ? "Working…"
                  : confirming.nextActive
                    ? "Activate"
                    : confirmAccepted
                      ? "Deactivate anyway"
                      : "Deactivate"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
