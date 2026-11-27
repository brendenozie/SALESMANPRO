export async function headers() {
  return new Map<string, string>();
}

export async function cookies() {
  return {
    get: () => undefined,
    getAll: () => [],
    has: () => false,
    toString: () => "",
  };
}
