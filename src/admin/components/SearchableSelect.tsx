import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type SearchableSelectOption = {
  value: string;
  label: string;
};

type SearchableSelectProps = {
  options: SearchableSelectOption[];
  /** Currently selected value (string ids, same convention as the Radix selects). */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  /** Fired when focus leaves the combobox entirely (used for touched-state hints). */
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
};

// Same field chrome as the Radix SelectTrigger: h-9 (max-lg:min-h-11), border,
// rounded-md, shadow-xs. aria-invalid matches the Input component.
const TRIGGER_CLASSES =
  "border-input flex h-9 w-full max-lg:min-h-11 max-lg:text-base items-center justify-between gap-2 rounded-md border bg-white px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none disabled:cursor-not-allowed disabled:opacity-50 text-gray-900";

/**
 * Searchable single-select combobox (no external dependency).
 *
 * - Clicking the field opens it and turns it into a text input; the list
 *   filters live as you type (case-insensitive substring match, options
 *   starting with the query come first).
 * - ArrowUp/ArrowDown move the highlight, Enter selects, Escape closes.
 * - Clicking outside closes the list.
 * - The selected option's label is shown in the field when closed.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  emptyMessage = "No results found",
  disabled = false,
  className,
  onBlur,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const refocusTriggerRef = useRef(false);
  const listboxId = useId();

  const selectedLabel = options.find((o) => o.value === value)?.label ?? null;

  // Case-insensitive substring filter; names starting with the query rank first.
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalizedQuery) return options;
    const startsWith: SearchableSelectOption[] = [];
    const contains: SearchableSelectOption[] = [];
    for (const option of options) {
      const label = option.label.toLowerCase();
      if (label.startsWith(normalizedQuery)) startsWith.push(option);
      else if (label.includes(normalizedQuery)) contains.push(option);
    }
    return startsWith.concat(contains);
  }, [options, normalizedQuery]);

  // Keep the highlight inside the visible list (options or query may change while open).
  const highlightedIndex = filtered.length
    ? Math.min(Math.max(activeIndex, 0), filtered.length - 1)
    : -1;

  const openList = () => {
    if (disabled || open) return;
    setQuery("");
    const selectedIndex = options.findIndex((o) => o.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const closeList = (refocusTrigger: boolean) => {
    if (!open) return;
    refocusTriggerRef.current = refocusTrigger;
    setOpen(false);
    setQuery("");
  };

  const selectOption = (option: SearchableSelectOption) => {
    if (option.value !== value) onChange(option.value);
    closeList(true);
  };

  // Move focus to the input once the list opens, and back to the trigger when
  // the list closes via selection or Escape (focus is not lost to <body>).
  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else if (refocusTriggerRef.current) {
      refocusTriggerRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  // Clicking outside the combobox closes the list.
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeList(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  // Keep the highlighted option in view while navigating with the keyboard.
  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    listRef.current
      ?.querySelector(`[data-index="${highlightedIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex]);

  const handleRootBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    // Focus merely moved between the trigger and the input/list — not a blur.
    if (rootRef.current?.contains(event.relatedTarget as Node | null)) return;
    setOpen(false);
    setQuery("");
    onBlur?.();
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => {
        if (!filtered.length) return i;
        if (event.key === "ArrowDown") return Math.min(i + 1, filtered.length - 1);
        return Math.max(i - 1, 0);
      });
    } else if (event.key === "Enter") {
      // Never submit the surrounding form from the filter input.
      event.preventDefault();
      const option = filtered[highlightedIndex];
      if (option) selectOption(option);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeList(true);
    } else if (event.key === "Tab") {
      closeList(false);
    }
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList();
    }
  };

  return (
    <div
      ref={rootRef}
      className={cn("relative", className)}
      onBlur={handleRootBlur}
    >
      {open ? (
        <div
          className={cn(
            TRIGGER_CLASSES,
            "gap-2 focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]",
          )}
        >
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-haspopup="listbox"
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-invalid={ariaInvalid || undefined}
            aria-activedescendant={
              highlightedIndex >= 0 ? `${listboxId}-option-${highlightedIndex}` : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className="h-full w-full min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-muted-foreground"
          />
          <ChevronDownIcon className="size-4 shrink-0 rotate-180 opacity-50" />
        </div>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-expanded="false"
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid || undefined}
          disabled={disabled}
          onClick={openList}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            TRIGGER_CLASSES,
            "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:ring-[3px]",
            !selectedLabel && "text-muted-foreground",
          )}
        >
          <span className="truncate">{selectedLabel ?? placeholder}</span>
          <ChevronDownIcon className="size-4 shrink-0 opacity-50" />
        </button>
      )}

      {open && (
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="absolute top-full left-0 z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-white p-1 text-gray-900 shadow-md"
        >
          {filtered.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground max-lg:min-h-11 max-lg:flex max-lg:items-center">
              {emptyMessage}
            </p>
          ) : (
            filtered.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <div
                  key={option.value}
                  id={`${listboxId}-option-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectOption(option)}
                  className={cn(
                    "relative flex w-full max-lg:min-h-11 cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm select-none capitalize bg-white text-gray-900",
                    isHighlighted && "bg-accent text-accent-foreground",
                  )}
                >
                  {option.label}
                  {isSelected && (
                    <span className="absolute right-2 flex size-3.5 items-center justify-center">
                      <CheckIcon className="size-4" />
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
