// Anatomy (AN) body: a struct card with grouped fields, plus typed sections
// (pointer-tree, twin-trees, reference-grid). Every source excerpt is checked
// against its file at the pin; the struct's field groups and every
// reference-grid row are then checked against the excerpt text itself.

import { z } from "zod";
import { githubBlobUrl, isElision, parseLineRange, verifyExcerpt, type CodeSource, type LineRange } from "./excerpt.ts";
import type { ArticleContext } from "./content.ts";
import type { TreeNode } from "./anatomy-layout.ts";

const SourceSchema = z.object({
  file: z.string(),
  lines: z.coerce.string(),
  code: z.string(),
});

const TreeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z.object({
    name: z.string().min(1),
    children: z.array(TreeNodeSchema).optional(),
  }),
);

// Section ids become DOM ids (the section's <section id="...">), so they must
// look like one: lowercase, starting with a letter, hyphen-separated.
const SectionIdSchema = z.string().regex(/^[a-z][a-z0-9-]*$/);

const StructGroupSchema = z.object({
  key: z.string().regex(/^[A-Z]{2}$/),
  name: z.string(),
  fields: z.array(z.string()).min(1),
  what: z.string(),
});

const StructSchema = z.object({
  name: z.string(),
  source: SourceSchema,
  groups: z.array(StructGroupSchema),
});

const RowSchema = z.object({
  name: z.string(),
  value: z.coerce.string(),
  example: z.string(),
});

const PointerTreeSectionSchema = z.object({
  kind: z.literal("pointer-tree"),
  id: SectionIdSchema,
  title: z.string(),
  body: z.string(),
  jsx: z.string(),
  tree: TreeNodeSchema,
  source: SourceSchema.nullable().default(null),
});

const TwinTreesSectionSchema = z.object({
  kind: z.literal("twin-trees"),
  id: SectionIdSchema,
  title: z.string(),
  body: z.string(),
  nodes: z.array(z.string()).min(1),
  source: SourceSchema.nullable().default(null),
});

const ReferenceGridSectionSchema = z.object({
  kind: z.literal("reference-grid"),
  id: SectionIdSchema,
  title: z.string(),
  body: z.string().nullable().default(null),
  source: SourceSchema,
  rows: z.array(RowSchema).min(1),
});

const AnatomySectionSchema = z.discriminatedUnion("kind", [
  PointerTreeSectionSchema,
  TwinTreesSectionSchema,
  ReferenceGridSectionSchema,
]);

const AnatomySchema = z.object({
  deck: z.string(),
  struct: StructSchema,
  sections: z.array(AnatomySectionSchema).min(1),
  tracked_symbols: z.array(z.object({ symbol: z.string(), file: z.string(), used_in: z.string() })).default([]),
});

export interface StructGroup {
  key: string;
  name: string;
  fields: string[];
  what: string;
}

interface SectionBase {
  id: string;
  title: string;
  body: string | null;
}

export type AnatomySection =
  | (SectionBase & { kind: "pointer-tree"; jsx: string; tree: TreeNode; source: CodeSource | null })
  | (SectionBase & { kind: "twin-trees"; nodes: string[]; source: CodeSource | null })
  | (SectionBase & { kind: "reference-grid"; rows: { name: string; value: string; example: string }[]; source: CodeSource });

export interface AnatomyBody {
  deck: string;
  struct: { name: string; source: CodeSource; groups: StructGroup[] };
  sections: AnatomySection[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type FieldLanguage = "js" | "rb";

// How each language writes a field in a struct excerpt. `field` captures the
// name in one of its groups; `written` shows a name the way the source does.
const FIELD_RULES: Record<FieldLanguage, { field: RegExp; written: (name: string) => string }> = {
  js: { field: /\bthis\.(\w+)\s*=(?!=)/g, written: (name) => `this.${name}` },
  // `env[KEY] =`, `env["KEY"] =` and `@ivar =`, each also with `||=`. A key held
  // in a variable (`env[field] =`) starts lowercase, so it isn't a field.
  rb: {
    field: /(?:\benv\[(?:"([A-Z]\w*)"|'([A-Z]\w*)'|([A-Z]\w*))\]|(@[a-z_]\w*))\s*(?:\|\|)?=(?![=~>])/g,
    written: (name) => (name.startsWith("@") ? name : `env[${name}]`),
  },
};

export function fieldLanguage(file: string): FieldLanguage | null {
  if (file.endsWith(".js")) return "js";
  if (file.endsWith(".rb")) return "rb";
  return null;
}

// Whole-line elisions and comments, which never count as code. `#` starts a
// comment in Ruby only: in JavaScript it starts a private field.
function isSkipped(line: string, language: FieldLanguage | null): boolean {
  return isElision(line) || line.trim().startsWith(language === "rb" ? "#" : "//");
}

// Unique field names assigned in the excerpt, in order.
export function assignedFields(code: string, language: FieldLanguage = "js"): string[] {
  const fields = new Set<string>();
  for (const line of code.split("\n")) {
    if (isSkipped(line, language)) continue;
    for (const match of line.matchAll(FIELD_RULES[language].field)) {
      const name = match.slice(1).find((group) => group !== undefined);
      if (name) fields.add(name);
    }
  }
  return [...fields];
}

// The boundary after the value stops `1` matching `10`; a value that ends in a
// quote or bracket has no word boundary there and needs none.
function rowIsInExcerpt(code: string, name: string, value: string, language: FieldLanguage | null): boolean {
  const end = /\w$/.test(value) ? "\\b" : "";
  const pattern = new RegExp(`\\b${escapeRegExp(name)}\\s*=\\s*${escapeRegExp(value)}${end}`);
  return code.split("\n").some((line) => !isSkipped(line, language) && pattern.test(line));
}

export function parseAnatomy(raw: unknown, { repo, pin, reader }: ArticleContext): AnatomyBody {
  const data = AnatomySchema.parse(raw);
  const problems: string[] = [];

  function verifySource(label: string, source: z.infer<typeof SourceSchema>): CodeSource {
    let lines: LineRange = { start: 1, end: 1 };
    try {
      lines = parseLineRange(source.lines);
      const check = verifyExcerpt(reader.readAtCommit(pin, source.file), source.code, lines);
      if (!check.ok) problems.push(`${label} (${source.file}:${source.lines}): ${check.reason}`);
    } catch (error) {
      problems.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
    return {
      file: source.file,
      lines,
      url: githubBlobUrl(repo, pin, source.file, lines),
      code: source.code.replace(/\n+$/, ""),
    };
  }

  const groupKeys = data.struct.groups.map((g) => g.key);
  if (new Set(groupKeys).size !== groupKeys.length) problems.push("group keys must be unique");

  const structSource = verifySource("struct", data.struct.source);
  const language = fieldLanguage(data.struct.source.file);

  const fieldGroupCount = new Map<string, number>();
  for (const group of data.struct.groups) {
    for (const field of group.fields) {
      fieldGroupCount.set(field, (fieldGroupCount.get(field) ?? 0) + 1);
    }
  }
  for (const [field, count] of fieldGroupCount) {
    if (count > 1) problems.push(`struct: field "${field}" is in more than one group`);
  }
  if (language === null) {
    problems.push(`struct: no field rule for ${data.struct.source.file}`);
  } else {
    const assigned = assignedFields(data.struct.source.code, language);
    for (const field of fieldGroupCount.keys()) {
      if (!assigned.includes(field)) problems.push(`struct: field "${field}" is not assigned in the excerpt`);
    }
    for (const field of assigned) {
      if (!fieldGroupCount.has(field)) {
        problems.push(`struct: "${FIELD_RULES[language].written(field)}" is assigned in the excerpt but is in no group`);
      }
    }
  }

  const sectionIds = data.sections.map((s) => s.id);
  if (new Set(sectionIds).size !== sectionIds.length) problems.push("section ids must be unique");
  if (sectionIds.includes("struct")) problems.push('"struct" cannot be a section id');
  if (sectionIds.includes("struct-name")) problems.push('"struct-name" cannot be a section id');

  const sections: AnatomySection[] = data.sections.map((section): AnatomySection => {
    const body = section.body;
    switch (section.kind) {
      case "reference-grid": {
        const source = verifySource(section.id, section.source);
        for (const row of section.rows) {
          if (!rowIsInExcerpt(source.code, row.name, row.value, fieldLanguage(source.file))) {
            problems.push(`${section.id}: row ${row.name} = ${row.value} is not in the excerpt`);
          }
        }
        return { id: section.id, title: section.title, body, kind: "reference-grid", rows: section.rows, source };
      }
      case "pointer-tree": {
        const source = section.source ? verifySource(section.id, section.source) : null;
        return { id: section.id, title: section.title, body, kind: "pointer-tree", jsx: section.jsx, tree: section.tree, source };
      }
      case "twin-trees": {
        const source = section.source ? verifySource(section.id, section.source) : null;
        return { id: section.id, title: section.title, body, kind: "twin-trees", nodes: section.nodes, source };
      }
      default: {
        const unreachable: never = section;
        throw new Error(`unknown section kind: ${JSON.stringify(unreachable)}`);
      }
    }
  });

  const sourceFileFor = (usedIn: string): string | undefined =>
    usedIn === "struct" ? structSource.file : sections.find((s) => s.id === usedIn)?.source?.file;

  for (const tracked of data.tracked_symbols) {
    const file = sourceFileFor(tracked.used_in);
    if (file === undefined) {
      problems.push(`tracked symbol ${tracked.symbol} is used_in "${tracked.used_in}", which is not struct or a section with a source`);
    } else if (file !== tracked.file) {
      problems.push(`tracked symbol ${tracked.symbol}: file ${tracked.file} does not match ${tracked.used_in}'s file ${file}`);
    }
  }

  if (problems.length > 0) throw new Error(`excerpt check failed at ${pin}:\n  ${problems.join("\n  ")}`);
  return {
    deck: data.deck,
    struct: { name: data.struct.name, source: structSource, groups: data.struct.groups },
    sections,
  };
}
