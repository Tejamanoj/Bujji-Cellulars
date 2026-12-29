import {addSpec, specKey} from "./specifications";
// Only parse inert markup on the server. No scripts or secondary requests.
import { parse } from "next/dist/compiled/node-html-parser";

type Data = Record<string,unknown>;
const object = (v:unknown):Data => v && typeof v === "object" && !Array.isArray(v) ? v as Data : {};
const many = (v:unknown):unknown[] => Array.isArray(v) ? v : [v];
const str = (v:unknown) => typeof v === "string" || typeof v === "number" ? String(v).trim() : "";

export function extractSpecs(html:string, category:string, product:Data = {}, description="") {
  const out:Record<string,string> = {};
  const add = (k:string,v:string,extra=false) => addSpec(out,k,v,category,extra);
  for (const prop of many(product.additionalProperty)) {
    const field=object(prop);
    const value=object(field.value);
    const raw=str(field.value) || str(value.value) || str(value.name);
    const unit=str(field.unitText) || str(value.unitText);
    if (raw) add(str(field.name) || str(field.propertyID), raw + (unit && !raw.toLowerCase().endsWith(unit.toLowerCase()) ? " "+unit : ""),true);
  }
  for (const [label,v] of Object.entries(product)) {
    if (!specKey(label,category)) continue;
    const attr=object(v);
    const value=str(v) || str(attr.value) || str(attr.name);
    if (value) add(label,[value,str(attr.unitText)].filter(Boolean).join(" "));
  }

  const root=parse(html,{lowerCaseTagName:true});
  for (const el of root.querySelectorAll("script, style, noscript, template, svg")) el.remove();
  for (const row of root.querySelectorAll("tr, dl, li, div, section, dt, p, span, h3, h4, strong").slice(0,30000)) {
    const tag=row.localName;
    const cells=row.childNodes.filter(c=>!!c.tagName);
    if (cells.length===2 && (tag==="tr" || tag==="li" || tag==="dl" || tag==="div")) {
      const label=cells[0].text.trim();
      if (specKey(label,category)) add(label,cells[1].structuredText);
    }
    if (cells.length>1) continue;
    const label=row.text.trim();
    if (label.length>300) continue;
    const pair=label.match(/^([^:：]{1,60})[:：]\s*(.+)$/);
    if (pair) add(pair[1],pair[2]);
    else if (specKey(label,category) && row.nextElementSibling) {
      const value=row.nextElementSibling.structuredText.trim();
      if (!specKey(value,category) && !value.includes("\n")) add(label,value);
    }
  }
  if (category==="smartphones") {
    // Use only explicit units and labels, never assign storage based on a bare GB number.
    const text=[str(product.name),str(product.description),description].join(" ").replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ");
    const patterns:Record<string,RegExp> = {
      RAM:/\b\d{1,2}\s*GB\s*(?:LPDDR\w*\s*)?RAM\b/gi,
      Storage:/\b\d{1,4}\s*(?:GB|TB)\s*(?:internal\s+)?(?:storage|ROM)\b/gi,
      Battery:/\b\d{3,5}(?:,\d{3})?\s*mAh\b/gi,
      "Refresh Rate":/\b\d{2,3}\s*Hz\b/gi,
      OS:/\b(?:Android|iOS)\s*\d{1,2}(?:\.\d+)?\b/gi,
      Display:/\b\d(?:\.\d+)?\s*(?:inch(?:es)?|["″])\s*(?:Super AMOLED|AMOLED|OLED|LCD|IPS LCD)?/gi,
      Processor:/\b(?:Snapdragon\s+\d\w*\s*(?:Gen\s*\d\+?|Elite)|(?:MediaTek\s+)?Dimensity\s+\d{3,4}\w*|Exynos\s+\d{3,4})\b/gi,
      Camera:/\b\d{1,3}\s*MP\s*(?:rear|main|primary)\s*camera\b/gi,
    };
    for(const [label,re] of Object.entries(patterns)){
      const values=[...new Set((text.match(re)??[]).map(x=>x.replace(/\s*(?:RAM|storage|ROM)$/i,"").trim()))];
      if(values.length===1) add(label,values[0]);
    }
  }
  return out;
}
