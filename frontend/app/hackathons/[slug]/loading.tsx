import { Block } from "../../components/skeleton";
import { Measure } from "../../components/primitives";

export default function Loading() {
  return (
    <main className="flex-1 py-10" aria-busy>
      <Measure wide className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <Block className="h-[30rem]" />
        <div className="grid content-start gap-6">
          <Block className="aspect-[4/1] w-full" />
          <Block className="h-10 w-2/3" />
          <Block className="h-5 w-1/2" />
        </div>
      </Measure>
    </main>
  );
}
