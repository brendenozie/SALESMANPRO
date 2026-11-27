import React, { Suspense, ComponentType } from "react";

export default function dynamic<P extends object = any>(
  loader: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
  options?: { loading?: () => React.ReactNode; ssr?: boolean }
) {
  const LazyComp = React.lazy(async () => {
    try {
      const mod = await loader();
      if (typeof mod === "function") return { default: mod as ComponentType<P> };
      return mod as { default: ComponentType<P> };
    } catch {
      return { default: (() => null) as unknown as ComponentType<P> };
    }
  });

  const Fallback = options?.loading;
  return function DynamicWrapper(props: P) {
    return (
      <Suspense fallback={Fallback ? <Fallback /> : null}>
        <LazyComp {...props} />
      </Suspense>
    );
  };
}
