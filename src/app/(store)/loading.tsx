export default function StoreLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-8 w-52 animate-pulse rounded-xl bg-[#F4F6FA]" />
      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-72 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F4F6FA]"
          />
        ))}
      </div>
    </div>
  );
}
