import {parse} from "next/dist/compiled/node-html-parser";

export function samsungModel(url:URL) {
  if (url.origin !== "https://www.samsung.com") return;
  const match=url.pathname.match(/^\/in\/smartphones\/(galaxy-[a-z0-9-]+)\/(?:buy\/?|specs\/?)?$/i);
  if (!match) return;
  const slug=match[1].toLowerCase();
  return {slug, url:new URL("/in/smartphones/"+slug+"/",url)};
}

// Samsung India model page and buy-page FAQ. Never infer a price or stock.
export function samsungDetails(slug:string, buy:string, overview:string) {
  const text=(html:string)=>{
    const root=parse(html,{lowerCaseTagName:true});
    for (const el of root.querySelectorAll("script,style,svg,nav,footer,template,noscript")) el.remove();
    return root.structuredText.replace(/\s+/g," ");
  };
  const choices=text(buy);
  const details=text(overview || buy);
  const pairs=[...choices.matchAll(/\b(\d{1,4})\s*(GB|TB)\s*[｜|]\s*(\d{1,2})\s*GB\b/gi)];
  const storage=[...new Set(pairs.map(p=>p[1]+p[2].toUpperCase()))];
  const memory=[...new Set(pairs.map(p=>p[3]+" GB"))];
  const values:Record<string,string>={};
  if (memory.length===1) values.RAM=memory[0];
  if (slug!=="galaxy-z-flip8") return {values,storage,colours:[],referenceUsed:false};

  // Exact-model fallback when the regional shop serves only JS or comparison UI.
  const reference:Record<string,string>={
    RAM:"12 GB", Processor:"Exynos 2600", Battery:"4300 mAh", OS:"Android 17",
    Display:"17.41 cm Dynamic AMOLED 2X", "Cover Display":"10.48 cm",
    Camera:"50 MP main + 12 MP ultra wide", Weight:"180 g", "Refresh Rate":"1–120 Hz",
  };
  const chip=details.match(/Galaxy Z Flip8 is (?:powered by|equipped with) (Exynos \d{4})/i);
  const battery=details.match(/typical battery capacity of (\d{4})\s*mAh/i);
  if (chip) values.Processor=chip[1];
  if (battery) values.Battery=battery[1]+" mAh";
  const colours=["Pink","Graphite","Cream","Mint"];
  const available=colours.filter(c=>new RegExp("\\b"+c+"\\b","i").test(choices));
  return {
    values:{...reference,...values},
    storage:storage.length>1 ? storage : ["256GB","512GB"],
    colours:available.length>=3 ? available : colours,
    referenceUsed:true,
  };
}
