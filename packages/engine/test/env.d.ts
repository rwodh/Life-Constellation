// Vite import suffixes used by the tests (vite is a transitive dependency, so its client types aren't reachable).
declare module "*?raw" {
  const source: string;
  export default source;
}
declare module "*?worker" {
  const WorkerFactory: new () => Worker;
  export default WorkerFactory;
}
declare module "*?url" {
  const url: string;
  export default url;
}
declare module "*.css";
