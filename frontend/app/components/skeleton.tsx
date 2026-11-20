import { Measure } from "./primitives";

/**
 * The shape of a page that is still on its way.
 *
 * Shown by a route's `loading.tsx` the moment a link is pressed. Without one,
 * a page that reads the chain on the server left the previous page on screen
 * for the seconds that took, and a click that changes nothing reads as a click
 * that missed.
 */
export function Block({ className }: { className: string }) {
  return <div aria-hidden className={`animate-pulse rounded-[1rem] bg-paper-sunk ${className}`} />;
}

/** A heading band and a grid of cards, which is most of what this site lists. */
export function CardsSkeleton({ title, cards = 6 }: { title: string; cards?: number }) {
  return (
    <main className="flex-1" aria-busy>
      <section className="border-b border-rule">
        <Measure wide className="py-7 sm:py-8">
          <h1 className="text-[clamp(2rem,4vw,3rem)]">{title}</h1>
        </Measure>
      </section>

      <Measure wide className="pb-12 pt-6">
        <Block className="h-10 w-full max-w-[40rem] rounded-full" />

        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: cards }, (_, index) => (
            <Block key={index} className="h-[26rem]" />
          ))}
        </div>
      </Measure>
    </main>
  );
}
