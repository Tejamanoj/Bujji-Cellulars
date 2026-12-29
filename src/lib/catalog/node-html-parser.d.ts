declare module "next/dist/compiled/node-html-parser" {
  interface Element {
    tagName?: string;
    localName: string;
    text: string;
    structuredText: string;
    childNodes: Element[];
    nextElementSibling?: Element;
    remove(): void;
    querySelectorAll(selector: string): Element[];
  }
  export function parse(source:string, options:{lowerCaseTagName:boolean}): Element;
}
