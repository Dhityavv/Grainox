"use client";

function parseDelimitedRow(rowStr: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < rowStr.length; i++) {
    const c = rowStr[i];
    if (c === '"') {
      if (inQuotes && rowStr[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

export function jsonToCsv(jsonStr: string): string {
  const data = JSON.parse(jsonStr);
  const arr = Array.isArray(data) ? data : [data];
  if (arr.length === 0) return "";

  const headers = Array.from(new Set(arr.flatMap((item) => Object.keys(item || {}))));
  const rows = [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(",")];

  for (const obj of arr) {
    const row = headers.map((h) => {
      let val = (obj as any)?.[h];
      if (val === undefined || val === null) return '""';
      if (typeof val === "object") val = JSON.stringify(val);
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    });
    rows.push(row.join(","));
  }

  return rows.join("\n");
}

export function csvToJson(csvStr: string, delimiter: string = ","): string {
  const lines = csvStr.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return "[]";

  const headers = parseDelimitedRow(lines[0], delimiter);
  const result: any[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseDelimitedRow(lines[i], delimiter);
    const obj: Record<string, any> = {};

    headers.forEach((h, idx) => {
      let val: any = values[idx] ?? "";
      if (typeof val === "string") {
        if (/^-?\d+(\.\d+)?$/.test(val.trim())) {
          val = Number(val.trim());
        } else if (val.toLowerCase() === "true") {
          val = true;
        } else if (val.toLowerCase() === "false") {
          val = false;
        }
      }
      obj[h] = val;
    });

    result.push(obj);
  }

  return JSON.stringify(result, null, 2);
}

export function csvToTsv(csvStr: string): string {
  const lines = csvStr.trim().split(/\r?\n/).filter(Boolean);
  return lines
    .map((line) =>
      parseDelimitedRow(line, ",")
        .map((cell) => cell.replace(/\t/g, " "))
        .join("\t")
    )
    .join("\n");
}

export function tsvToCsv(tsvStr: string): string {
  const lines = tsvStr.trim().split(/\r?\n/).filter(Boolean);
  return lines
    .map((line) =>
      parseDelimitedRow(line, "\t")
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");
}

export function jsonToYaml(jsonStr: string): string {
  const obj = JSON.parse(jsonStr);

  function stringify(val: any, indent: number = 0): string {
    const spaces = " ".repeat(indent);
    if (val === null || val === undefined) return "null";
    if (typeof val === "boolean" || typeof val === "number") return String(val);
    if (typeof val === "string") {
      return val.includes("\n") || val.includes(":") ? `"${val.replace(/"/g, '\\"')}"` : val;
    }
    if (Array.isArray(val)) {
      if (val.length === 0) return "[]";
      return val.map((item) => `${spaces}- ${stringify(item, indent + 2).trimStart()}`).join("\n");
    }
    if (typeof val === "object") {
      const keys = Object.keys(val);
      if (keys.length === 0) return "{}";
      return keys
        .map((k) => {
          const v = val[k];
          if (typeof v === "object" && v !== null && Object.keys(v).length > 0) {
            return `${spaces}${k}:\n${stringify(v, indent + 2)}`;
          }
          return `${spaces}${k}: ${stringify(v, indent + 2)}`;
        })
        .join("\n");
    }
    return String(val);
  }

  return stringify(obj, 0);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function jsonToXml(jsonStr: string, rootName: string = "root"): string {
  const obj = JSON.parse(jsonStr);

  function toXml(val: any, tag: string, indent: number): string {
    const pad = "  ".repeat(indent);
    const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, "_") || "item";
    if (val === null || val === undefined) {
      return `${pad}<${safeTag} />`;
    }
    if (Array.isArray(val)) {
      return val.map((item) => toXml(item, safeTag === "root" ? "item" : safeTag, indent)).join("\n");
    }
    if (typeof val === "object") {
      const children = Object.entries(val)
        .map(([k, v]) => toXml(v, k, indent + 1))
        .join("\n");
      return `${pad}<${safeTag}>\n${children}\n${pad}</${safeTag}>`;
    }
    return `${pad}<${safeTag}>${escapeXml(String(val))}</${safeTag}>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(obj, rootName, 0)}`;
}

export function xmlToJson(xmlStr: string): string {
  if (typeof DOMParser === "undefined") {
    throw new Error("DOMParser tidak tersedia.");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, "application/xml");
  const parseError = doc.querySelector("parsererror");
  if (parseError) {
    throw new Error("Format XML tidak valid.");
  }

  function nodeToObj(node: Element): any {
    const children = Array.from(node.children);
    if (children.length === 0) {
      const text = node.textContent?.trim() ?? "";
      if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
      if (text === "true") return true;
      if (text === "false") return false;
      return text;
    }

    const obj: Record<string, any> = {};
    for (const child of children) {
      const val = nodeToObj(child);
      if (child.tagName in obj) {
        if (!Array.isArray(obj[child.tagName])) {
          obj[child.tagName] = [obj[child.tagName]];
        }
        obj[child.tagName].push(val);
      } else {
        obj[child.tagName] = val;
      }
    }
    return obj;
  }

  const root = doc.documentElement;
  return JSON.stringify({ [root.tagName]: nodeToObj(root) }, null, 2);
}

export function formatJson(jsonStr: string, minify: boolean = false): string {
  const parsed = JSON.parse(jsonStr);
  return minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
}
