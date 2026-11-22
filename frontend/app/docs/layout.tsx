import type { ReactNode } from "react";

import { Sidebar } from "./sidebar";
import { Toc } from "./toc";

/**
 * Three columns: the map on the left, the page in the middle and where you are
 * in it on the right. The outer two hold still while the page scrolls.
 */
export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <main id="top" className="flex-1">
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-8 px-6 pt-8 pb-20 sm:px-8 lg:flex-row lg:gap-12 lg:pt-10">
        <Sidebar />
        {children}
        <Toc />
      </div>
    </main>
  );
}
