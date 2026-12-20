// From vue-component-type-helpers (MIT, vuejs/language-tools): a ref's type, generic components too.
export type ComponentExposed<T> = T extends new (...args: any) => {
  vapor: true
  exposeProxy: infer E
}
  ? NonNullable<E>
  : T extends new (...args: any) => infer E
    ? E
    : T extends (props: any, ctx: any, expose: (exposed: infer E) => any, ...args: any) => any
      ? NonNullable<E>
      : {}
