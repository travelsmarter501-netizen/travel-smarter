// Test double for next/headers: an in-memory cookie jar (empty unless the test fills globalThis.__cookies).
export async function cookies() {
  const jar = (globalThis.__cookies ??= new Map());
  return {
    get: (name) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })),
    set: (name, value) => { jar.set(name, value); },
    delete: (name) => { jar.delete(name); },
  };
}
export async function headers() {
  return new Headers();
}
