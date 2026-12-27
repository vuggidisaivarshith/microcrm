export interface ParsedCsvContact {
  name: string;
  phone: string;
  tags: string[];
  notes: string;
}

export interface CsvImportResult {
  contacts: ParsedCsvContact[];
  skippedDuplicates: number;
  error?: string;
}

export function splitCsvRow(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function parseCsvContacts(
  csvText: string,
  existingPhones: Iterable<string> = []
): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      contacts: [],
      skippedDuplicates: 0,
      error: "CSV needs a header row and at least 1 contact",
    };
  }

  const headers = splitCsvRow(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headers.findIndex((h) => h.includes("name"));
  const phoneIdx = headers.findIndex(
    (h) => h.includes("phone") || h.includes("mobile") || h.includes("whatsapp")
  );
  const tagsIdx = headers.findIndex((h) => h.includes("tag"));
  const notesIdx = headers.findIndex((h) => h.includes("note"));

  if (nameIdx === -1 || phoneIdx === -1) {
    return {
      contacts: [],
      skippedDuplicates: 0,
      error: "CSV must include Name and Phone columns",
    };
  }

  const seen = new Set(
    Array.from(existingPhones)
      .map((p) => p.replace(/\D/g, "").slice(-10))
      .filter(Boolean)
  );
  const contacts: ParsedCsvContact[] = [];
  let skippedDuplicates = 0;

  for (const rowLine of lines.slice(1)) {
    const cols = splitCsvRow(rowLine);
    const name = cols[nameIdx]?.trim();
    const phone = cols[phoneIdx]?.trim();
    if (!name || !phone) continue;

    const norm = phone.replace(/\D/g, "").slice(-10);
    if (norm && seen.has(norm)) {
      skippedDuplicates++;
      continue;
    }
    if (norm) seen.add(norm);

    contacts.push({
      name,
      phone,
      tags:
        tagsIdx >= 0 && cols[tagsIdx]
          ? cols[tagsIdx]
              .split(/[;|]/)
              .map((t) => t.trim())
              .filter(Boolean)
          : ["Imported"],
      notes: notesIdx >= 0 ? cols[notesIdx] ?? "" : "",
    });
  }

  return { contacts, skippedDuplicates };
}
