// Bloom only uses React Native components (values), never HTML tags, so JSX types stay loose.
declare namespace JSX {
  type Element = any;
  interface IntrinsicElements {
    [name: string]: any;
  }
  interface ElementAttributesProperty {
    props: {};
  }
}
declare function setTimeout(cb: () => void, ms?: number): any;
declare function setInterval(cb: () => void, ms?: number): any;
declare function clearInterval(id: any): void;
declare function clearTimeout(id: any): void;
