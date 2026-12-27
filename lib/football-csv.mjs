// Project fields as each row closes. Unused columns still count toward row width.
export function parseCsv(text, columns) {
  const wanted = columns && new Set(columns);
  let headers, selected, record = {}, col = 0, start = 0, quoted = false, hasData = false;
  const rows = [], names = [];
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') i++;
      else quoted = !quoted;
      continue;
    }
    if (quoted || (ch !== "," && ch !== "\r" && ch !== "\n" && i < text.length)) continue;
    if (i > start) hasData = true;
    if (!headers || selected[col]) {
      const raw = text.slice(start, i);
      const value = raw.startsWith('"') ? raw.slice(1, -1).replaceAll('""', '"') : raw;
      if (!headers) names.push(value);
      else record[headers[col]] = value;
    }
    col++;
    if (ch !== ",") {
      if (!headers && hasData) {
        headers = names.slice();
        if (headers.some((h) => !h) || new Set(headers).size !== headers.length) throw new Error("Missing or duplicate CSV headers");
        selected = headers.map((name) => !wanted || wanted.has(name));
      } else if (hasData) {
        if (col !== headers.length) throw new Error("CSV row width differs from header");
        rows.push(record);
      }
      if (ch === "\r" && text[i + 1] === "\n") i++;
      names.length = 0;
      record = {};
      col = 0;
      hasData = false;
    }
    start = i + 1;
  }
  if (quoted) throw new Error("Unterminated quoted CSV field");
  if (!headers) throw new Error("Missing or duplicate CSV headers");
  return rows;
}
