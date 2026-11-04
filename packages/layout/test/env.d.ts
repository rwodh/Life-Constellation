// Vite import suffixes used by the tests (vite is a transitive dependency, so its client types aren't reachable).
declare module "*?raw" {
  const source: string;
  export default source;
}
declare module "*.css";
