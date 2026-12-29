import "nsh/types";

declare module "nsh/types" {
  namespace JSX {
    interface IntrinsicAttributes {
      /// `Each` takes a function here, and its own type says so.
      key?: unknown;
    }
  }
}
