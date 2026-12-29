// Shared by the server importer and the plain-text paste tool.
const aliases: Record<string,string[]> = {
  RAM: ["Memory (RAM)", "Memory RAM Size", "Memory (GB)", "Installed RAM", "RAM Size", "RAM Capacity", "RAM Memory Installed Size"],
  Storage: ["Internal Storage","Storage (GB)","Storage Capacity","Internal Memory","ROM","Memory Storage Capacity","Storage Size"],
  Processor: ["Chipset","CPU","SoC","Processor Type","Processor Name","Mobile Platform"],
  Display: ["Display Size","Screen Size","Size (Main Display)","Screen","Screen Diagonal"],
  Battery: ["Battery Capacity","Battery Capacity (mAh, Typical)","Battery Capacity (Typical)","Battery Size","Battery Power Rating","Capacity (Typical)","Typical Capacity"],
  Camera: ["Main Camera","Rear Camera","Rear Camera - Resolution","Primary Camera","Back Camera","Rear Camera Resolution"],
  OS: ["Operating System","Operating System Version","Platform OS"],
  Colour: ["Color","Colour Name","Color Name","Available Colours"],
  "Front Camera": ["Selfie Camera","Front Camera - Resolution","Front Camera Resolution"],
  "Display Technology": ["Display Type","Screen Type","Technology (Main Display)","Panel Type"],
  Resolution: ["Screen Resolution","Resolution (Main Display)","Display Resolution"],
  "Refresh Rate": ["Max Refresh Rate (Main Display)","Screen Refresh Rate","Display Refresh Rate"],
  Charging: ["Fast Charging","Charging Speed","Charging Power","Wired Charging"],
  "Network Type": ["Network","Cellular Technology","Network Technology"],
  "SIM Type": ["SIM","SIM Card Type"], "Dimensions": ["Dimensions (HxWxD, mm)","Product Dimensions"],
  Weight: ["Weight (g)","Item Weight","Product Weight"], "IP Rating": ["Ingress Protection"],
  "Bluetooth": ["Bluetooth Version"], "Wi-Fi": ["Wifi"], "USB": ["USB Type","USB Interface"],
  Warranty: ["Warranty Information","Manufacturer Warranty"], "Energy Rating": ["Star Rating"],
  Connectivity: [], Material: [], Capacity: [], "Door Type": [], Compressor: [], "Cooling Technology": [],
  "Power Capacity": [], Voltage: [], "Supported Load": [], Waveform: ["Waveform Type"], "Battery Type": [],
  Compatibility: [], "Power Rating": [], "CPU Speed": [], "CPU Type": [], "Expandable Storage": [],
  "Video Recording Resolution": [], "Fingerprint Sensor": [], Sensors: [], "Wireless Charging": [],
};
const normal = (s:string) => s.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const names = new Map<string,string>();
for (const [name, variants] of Object.entries(aliases)) {
  for (const variant of [name,...variants]) names.set(normal(variant),name);
}

export function specKey(label:string, category:string) {
  const key = names.get(normal(label));
  if (category === "televisions" && key === "Display") return "Screen Size";
  if (category === "batteries" && key === "Battery") return "Battery Capacity";
  return key;
}

export function addSpec(out:Record<string,string>, label:string, raw:string, category:string, allowExtra=false) {
  const clean = label.replace(/\s+/g," ").replace(/[:：]+$/,"").trim();
  if (!clean || clean.length > 60 || Object.keys(out).length >= 45) return;
  const key = specKey(clean,category) || (allowExtra && /^[\p{L}][\p{L}\p{N} ./()+,&%°_-]*$/u.test(clean) ? clean : "");
  let value = raw.replace(/\s+/g," ").trim();
  if (!key || key in out || !value || value.length > 240 || /^(?:[-—–]+|null|undefined|n\/?a|unknown)$/i.test(value)) return;
  if (/^(?:not available(?: in this combination)?|tooltip(?: close)?|close|durability|select (?:a )?(?:storage|colour|color)|available on samsung\.com)$/i.test(value)) return;
  if (normal(clean) === normal(value) || /[<>]/.test(value)) return;
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const unit = clean.match(/\((GB|mAh|g|Hz|W)(?:,\s*Typical)?\)$/i)?.[1];
    if (unit) value += " " + unit;
  }
  out[key] = value;
}

export function pastedSpecs(text:string, category:string) {
  const out:Record<string,string> = {};
  const lines = text.slice(0,30000).split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  for (let i=0;i<lines.length;i++) {
    const pair = lines[i].match(/^([^:：\t]{1,60}?)(?:[:：\t]+|\s{2,}|\s[-–—]\s)\s*(.+)$/);
    if (pair) addSpec(out,pair[1],pair[2],category,true);
    else if (specKey(lines[i],category) && lines[i+1] && !specKey(lines[i+1],category) && !/[:：\t]/.test(lines[i+1]))
      addSpec(out,lines[i],lines[++i],category);
  }
  return out;
}
