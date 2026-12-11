declare module "sharp" {
  type SharpOps = { operation: string[] };
  const sharp: {
    block: (ops: SharpOps) => void;
    unblock: (ops: SharpOps) => void;
  };
  export default sharp;
}
