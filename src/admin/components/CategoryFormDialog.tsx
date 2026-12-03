import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { slugify } from "@/data/catalog";
import type { ApiError } from "@/lib/api";
import {
  createCategory,
  createSubcategory,
  updateCategory,
  updateSubcategory,
  type CategoryBody,
} from "@/admin/lib/api";
import { Alert } from "@/admin/components/ui/alert";
import { Button } from "@/admin/components/ui/button";
import { Input } from "@/admin/components/ui/input";
import { Label } from "@/admin/components/ui/label";
import { Textarea } from "@/admin/components/ui/textarea";

/** A category or subcategory node as its consumers need it after a save. */
export interface SavedCategoryNode {
  id: string;
  name: string;
  slug: string;
}

export interface CategoryFormDialogProps {
  mode: "create" | "edit";
  kind: "category" | "subcategory";
  /** The existing node in edit mode. */
  initial?: { id: string; name: string; slug: string; description: string | null; sort_order: number };
  /** The parent category id — required for subcategory creation. */
  parentId?: string;
  onClose: () => void;
  /** Called with the saved node — callers refresh their lists / select it. */
  onSaved: (saved: SavedCategoryNode) => void | Promise<void>;
}

function friendlyError(err: unknown): string {
  if (err instanceof Error) {
    const e = err as ApiError;
    if (e.status === 401) return "Your session has expired. Please sign in again.";
    if (e.status === 0 || !e.status) return "Network error — check your connection.";
  }
  return "Request failed";
}

/**
 * Create / edit dialog for categories and subcategories. The slug is
 * generated from the name until it is edited by hand; the display order
 * and description are optional. Validation, network and server errors
 * stay inside the dialog; a successful save calls onSaved and closes.
 */
export function CategoryFormDialog({
  mode,
  kind,
  initial,
  parentId,
  onClose,
  onSaved,
}: CategoryFormDialogProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [sortOrder, setSortOrder] = useState(
    initial?.sort_order !== undefined && initial?.sort_order !== null ? String(initial.sort_order) : "",
  );
  const [nameError, setNameError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /* Auto-slug from the name until the slug field is edited by hand. */
  useEffect(() => {
    if (!slugEdited) setSlug(slugify(name));
  }, [name, slugEdited]);

  const title =
    mode === "create"
      ? kind === "category"
        ? "Add category"
        : "Add subcategory"
      : `Edit ${kind}`;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setError(null);
    setSaving(true);
    const body: CategoryBody = {
      name: name.trim(),
      ...(slug.trim() && slug.trim() !== slugify(name) ? { slug: slug.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(sortOrder.trim() ? { sort_order: Number(sortOrder) } : {}),
    };
    try {
      let saved: SavedCategoryNode | undefined;
      if (kind === "category") {
        const res =
          mode === "create"
            ? await createCategory(body)
            : initial
              ? await updateCategory(initial.id, body)
              : null;
        const node = res?.category;
        if (node) saved = { id: String(node.id), name: node.name, slug: node.slug };
      } else {
        const res =
          mode === "create"
            ? parentId
              ? await createSubcategory(parentId, { ...body, name: body.name })
              : null
            : initial
              ? await updateSubcategory(initial.id, body)
              : null;
        const node = res?.subcategory;
        if (node) saved = { id: String(node.id), name: node.name, slug: node.slug };
      }
      await onSaved(
        saved ?? {
          id: initial?.id ?? "",
          name: name.trim(),
          slug: slug.trim() || slugify(name),
        },
      );
      onClose();
    } catch (err) {
      const ae = err as ApiError;
      if (ae.status === 409) {
        setError(ae.message || "A category with this name or slug already exists.");
      } else if (ae.status === 403) {
        setError("You do not have access to manage categories.");
      } else if (ae.status === 400 || ae.status === 422) {
        setError(ae.message || "Please check the highlighted fields.");
      } else {
        setError(friendlyError(err));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-form-title"
    >
      <div className="w-full max-w-md rounded-lg border bg-card p-5 shadow-lg">
        <h2 id="category-form-title" className="text-base font-semibold">
          {title}
        </h2>

        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-4" noValidate>
          {error && (
            <Alert tone="destructive">{error}</Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="category-name">Name</Label>
            <Input
              id="category-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={nameError}
              autoFocus
            />
            {nameError && <span className="text-xs text-destructive">Name is required.</span>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="category-slug">Slug</Label>
            <Input
              id="category-slug"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value);
              }}
              placeholder="auto-generated from the name"
            />
            <p className="text-xs text-muted-foreground">
              Used in the page URL (/products/&lt;category&gt;/&lt;type&gt;). Leave as generated or edit it.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category-description">Description</Label>
            <Textarea
              id="category-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown on the category and type pages (optional)"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category-sort">Display order</Label>
            <Input
              id="category-sort"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              placeholder="0"
            />
            <p className="text-xs text-muted-foreground">Lower numbers show first (optional).</p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : mode === "create" ? "Create" : "Save changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
