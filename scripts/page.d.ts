// What the scripts find in the pages they open: each project leaves its own names on the window.
/* eslint-disable @typescript-eslint/no-explicit-any -- what a project leaves there has no types */
interface Window {
  [name: string]: any;
}
declare const app: any;
declare const seen: any;
declare const __app: any;
declare const __orbit: any;
declare const inside: any;
declare const cleared: any;
