export function AdminLoadError({ message, retry }: { message: string; retry: () => Promise<void> }) {
  return (
    <div role="alert" className="rounded-2xl border bg-white p-6">
      <p className="text-sm text-red-700">{message}</p>
      <button type="button" className="mt-3 rounded-xl bg-blue-600 px-5 py-3 text-white"
        onClick={() => { void retry(); }}>Retry</button>
    </div>
  );
}
