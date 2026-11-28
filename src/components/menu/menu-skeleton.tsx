export function MenuSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true" aria-label="Loading the menu">
      <div className="border-b border-line bg-white px-4 py-3">
        <div className="h-[60px] w-24 rounded-full bg-sand" />
        <div className="mt-3 flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-7 w-20 rounded-full bg-sand" />
          ))}
        </div>
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-4">
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 rounded bg-sand" />
            <div className="h-3 w-1/3 rounded bg-sand" />
          </div>
          <div className="size-10 rounded-full bg-sand" />
        </div>
      ))}
    </div>
  );
}
