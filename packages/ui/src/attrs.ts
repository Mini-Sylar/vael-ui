import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  TextareaHTMLAttributes,
} from 'vue'

// Types only, behind `/* @vue-ignore */` in each component's props: an app's attributes and
// listeners fall through at runtime as before, and strict template checks accept them. Each name is
// also an editor suggestion, so a component lists only what works where its attributes land.
// `aria-*` is left out (vue-tsc accepts it on any component); an app allows anything else, such as
// microdata, with vue-tsc's `htmlAttributes` option.

type Listener = `on${string}`

// Vue-only, non-standard or shadow-DOM names, and ones that would replace a component's content.
type Unlisted =
  | `aria-${string}`
  | 'class'
  | 'style'
  | 'is'
  | 'innerHTML'
  | 'innerText'
  | 'textContent'
  | 'contenteditable'
  | 'enterKeyHint'
  | 'exportparts'
  | 'part'
  | 'about'
  | 'datatype'
  | 'inlist'
  | 'prefix'
  | 'property'
  | 'resource'
  | 'typeof'
  | 'vocab'
  | 'itemprop'
  | 'itemscope'
  | 'itemtype'
  | 'itemid'
  | 'itemref'
  | 'autosave'
  | 'color'
  | 'contextmenu'
  | 'radiogroup'
  | 'results'
  | 'security'
  | 'unselectable'

// What any component's root takes.
type Global =
  | 'id'
  | 'title'
  | 'role'
  | 'tabindex'
  | 'hidden'
  | 'inert'
  | 'lang'
  | 'dir'
  | 'translate'
  | 'draggable'

/** Only the named attributes and every listener, less the component's own names. */
type Some<T, Names extends PropertyKey, Own extends PropertyKey> = Pick<
  T,
  Exclude<Extract<keyof T, Names | Listener>, Own>
>

/** All of an element's attributes and listeners, less the component's own names. */
type All<T, Own extends PropertyKey> = Pick<T, Exclude<keyof T, Unlisted | Own>>

/** A component built from several elements: the attributes its root takes, and listeners. */
export type ElementAttrs<Own extends PropertyKey = never> = Some<HTMLAttributes, Global, Own>

/** A form control whose value posts through inner inputs: its root's attributes, and `form`. */
export type FormControlAttrs<Own extends PropertyKey = never> = Some<
  HTMLAttributes & {
    /** The `id` of the `<form>` the control belongs to, when it sits outside it. */
    form?: string
  },
  Global | 'form',
  Own
>

/** A text field: every `<input>` attribute, which reach its input. */
export type InputAttrs<Own extends PropertyKey = never> = All<
  // Vue's `autocomplete` union is too large to intersect with a component's props.
  Omit<InputHTMLAttributes, 'autocomplete'> & { autocomplete?: string },
  Own
>

/** A multi-line field: every `<textarea>` attribute. */
export type TextareaAttrs<Own extends PropertyKey = never> = All<TextareaHTMLAttributes, Own>

// Named, as for a root: "every key but these" over a button and a link together is a type
// TypeScript gives up on inside `h()` (too complex to represent).
type LinkNames =
  | Global
  | 'accesskey'
  | 'autofocus'
  | 'disabled'
  | 'download'
  | 'form'
  | 'formaction'
  | 'formenctype'
  | 'formmethod'
  | 'formnovalidate'
  | 'formtarget'
  | 'href'
  | 'hreflang'
  | 'media'
  | 'name'
  | 'ping'
  | 'referrerpolicy'
  | 'rel'
  | 'replace'
  | 'target'
  | 'to'
  | 'type'
  | 'value'

/** A button that can be a link or a router link (`as`): every button and link attribute. */
export type LinkAttrs<Own extends PropertyKey = never> = Some<
  ButtonHTMLAttributes & AnchorHTMLAttributes & { to?: unknown; replace?: boolean },
  LinkNames,
  Own
>
