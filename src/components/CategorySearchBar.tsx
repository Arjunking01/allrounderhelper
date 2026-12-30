import { Search, X } from 'lucide-react';

export function CategorySearchBar({
  value,
  onChange,
  placeholder = 'Search tools...',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative max-w-md">
      <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#168cff]" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Search tools"
        className="glass-card-premium w-full rounded-2xl pl-10 pr-9 py-2.5 text-sm text-navy-900 dark:text-[#f5f6fa] placeholder:text-navy-400 dark:placeholder:text-[#8c94a8] outline-none focus:border-[#168cff]/70 focus:ring-2 focus:ring-[#168cff]/20"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-ink-300"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
