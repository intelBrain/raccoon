import { parseJobInput, type ParsedJobInput } from "./job-input.ts";

export function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) +
    "-" +
    Math.random().toString(36).slice(2, 8)
  );
}

function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field.trim());
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseCsvJobs(text: string, defaultCurrency = "USD"): ParsedJobInput[] {
  const [headerRow, ...dataRows] = parseCsvRows(text.trim());
  if (!headerRow || dataRows.length === 0) {
    throw new Error("Add a CSV header and at least one job row.");
  }
  const headers = headerRow.map((header) => header.toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("The CSV contains duplicate column names.");
  const requiredHeaders = ["title", "location", "description", "skills"];
  if (requiredHeaders.some((header) => !headers.includes(header))) {
    throw new Error("CSV columns must include title, location, description, and skills.");
  }
  return dataRows.map((values, index) => {
    if (values.length > headers.length && values.slice(headers.length).some(Boolean)) {
      throw new Error(`CSV row ${index + 2} has more values than the header.`);
    }
    const row = Object.fromEntries(headers.map((header, column) => [header, values[column] ?? ""]));
    const skills = (row.skills as string).split("|").map((skill) => skill.trim()).filter(Boolean);
    try {
      return parseJobInput({
        ...row,
        descriptionMd: row.description,
        skills,
        benefits: (row.benefits as string | undefined)?.split("|").map((benefit) => benefit.trim()).filter(Boolean),
        salaryMin: row.salarymin,
        salaryMax: row.salarymax,
        jobType: row.jobtype,
        remote: row.remote,
        experienceLevel: row.experience,
        sourceUrl: row.sourceurl,
        responseHours: row.responsehours || "72",
      }, defaultCurrency);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid job details.";
      throw new Error(`CSV row ${index + 2}: ${message}`);
    }
  });
}
