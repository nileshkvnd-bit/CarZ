// Lets node tests import browser modules that carry ?v= cache-busting queries,
// and resolves the importmap's bare 'three' to the vendored build.
export async function resolve(specifier, context, next) {
  if (specifier === 'three') return next(new URL('../vendor/three-0.186.1.min.js', import.meta.url).href, context);
  if (specifier.includes('?v=')) return next(specifier.split('?v=')[0], context);
  return next(specifier, context);
}
