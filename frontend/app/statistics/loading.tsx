import { Block } from "../components/skeleton";
import { Measure } from "../components/primitives";

export default function Loading() {
  return (
    <main className="flex-1 py-12" aria-busy>
      <Measure wide>
        <h1 className="text-[clamp(2.6rem,4vw,3.75rem)] font-extrabold leading-none">Statistics</h1>

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Block key={index} className="h-[4.75rem]" />
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Block className="h-[24rem]" />
          <Block className="h-[24rem]" />
        </div>
      </Measure>
    </main>
  );
}
