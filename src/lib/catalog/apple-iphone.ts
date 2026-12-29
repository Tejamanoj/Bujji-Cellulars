import {parse} from "next/dist/compiled/node-html-parser";

// Only known Apple India model paths. Never follow arbitrary links found in product HTML.
export function iphoneSpecsUrl(url: URL) {
  if (url.origin !== "https://www.apple.com") return;
  const match=url.pathname.match(/^\/in\/(iphone-[0-9]{1,2}[a-z]?(?:-pro|-plus|-pro-max)?)(?:\/specs)?\/?$/i);
  const shop=url.pathname.match(/^\/in\/shop\/buy-iphone\/(iphone-\d{1,2}[a-z]?(?:-pro|-plus|-pro-max)?)\/?$/i);
  const model=(match ?? shop)?.[1]?.toLowerCase();
  if (model) return new URL("/in/"+model+"/specs/",url.origin);
}

// Fixed hardware facts only. No store prices, inventory or inferred RAM.
// https://www.apple.com/in/iphone-16/specs/ (base model only)
const base16:Record<string,string>={
  Processor:"A18", Display:"6.1″ Super Retina XDR OLED", Resolution:"2556 × 1179",
  Camera:"48 MP main + 12 MP ultra wide", "Front Camera":"12 MP TrueDepth",
  Battery:"Video playback up to 22 hours", OS:"iOS", "IP Rating":"IP68",
  Weight:"170 g", USB:"USB-C", "Wireless Charging":"MagSafe up to 25 W",
};
// https://www.apple.com/in/iphone-17/specs/ (Apple India, base iPhone 17 only)
const base17:Record<string,string>={
  Processor:"A19", Display:"6.3″ Super Retina XDR OLED", Resolution:"2622 × 1206",
  "Refresh Rate":"Up to 120 Hz", Camera:"48 MP main + 48 MP ultra wide",
  "Front Camera":"18 MP Center Stage", Battery:"Video playback up to 30 hours",
  OS:"iOS", "IP Rating":"IP68", Weight:"177 g", USB:"USB-C",
  "Wireless Charging":"MagSafe up to 25 W",
};

export function iphoneDetails(url:URL,html:string) {
  const reference=url.pathname==="/in/iphone-16/specs/"
    ? {facts:base16, storage:["128GB"], colours:["Black","White","Pink","Teal","Ultramarine"]}
    : url.pathname==="/in/iphone-17/specs/"
    ? {facts:base17, storage:["256GB","512GB"], colours:["Black","White","Mist Blue","Sage","Lavender"]}
    : undefined;
  const values:Record<string,string>={};
  let storage:string[]=[], colours:string[]=[];
  if (html) {
    const root=parse(html,{lowerCaseTagName:true});
    for (const el of root.querySelectorAll("script,style,svg,nav,footer,sup,noscript,template")) el.remove();
    const text=root.structuredText.replace(/[\u2010-\u2015]/g,"-").replace(/\s+/g," ");
    const capture=(key:string,re:RegExp)=>{const m=text.match(re); if(m) values[key]=m[1].trim();};
    capture("Processor",/\b(A\d{2}(?: Pro)?)\s+chip\b/i);
    capture("Display",/(\d(?:\.\d+)?[″"]\s*(?:\(diagonal\)\s*)?(?:all-screen )?OLED display)/i);
    capture("Resolution",/(\d{3,4}\s*[x×]\s*\d{3,4})-pixel resolution/i);
    capture("Refresh Rate",/refresh rates? (up to \d{2,3}\s*Hz)/i);
    capture("Camera",/(\d{1,3}\s*MP [a-z -]{1,35}camera system)/i);
    capture("Front Camera",/(\d{1,3}\s*MP (?:Center Stage|TrueDepth) camera)/i);
    capture("Battery",/(Video playback\s*:?\s*Up to \d+ hours)/i);
    capture("OS",/Operating System\s+(iOS(?: \d{1,2})?)\b/i);
    capture("Weight",/Weight:\s*(\d{2,3}\s*g)\b/i);
    capture("IP Rating",/Rated (IP\d{2})/i);
    capture("USB",/(USB-C) connector/i);
    capture("Wireless Charging",/(MagSafe wireless charging up to \d+\s*W)/i);
    const block=text.match(/\bCapacity\b(.{0,160}?)Size and Weight/i)?.[1] ?? "";
    storage=[...new Set((block.match(/\d+\s*(?:GB|TB)/gi)??[]).map(v=>v.replace(/\s/g,"").toUpperCase()))];
    const finish=text.match(/\bFinish\s+(.{1,145}?)\s+(?:Aluminium|Aluminum|Titanium|Ceramic Shield|Glass back|Capacity|Stainless steel)/i)?.[1];
    if (finish?.includes(",") && !/[^A-Za-z, -]/.test(finish)) colours=finish.split(",").map(v=>v.trim()).filter(Boolean);
  }
  const referenceUsed=!!reference && (!storage.length || !colours.length || Object.keys(reference.facts).some(k=>!values[k]));
  return {
    values: reference ? {...reference.facts,...values} : values,
    storage: storage.length ? storage : reference?.storage ?? [],
    colours: colours.length ? colours : reference?.colours ?? [],
    referenceUsed,
  };
}
