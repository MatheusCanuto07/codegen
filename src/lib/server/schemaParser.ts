export interface ColumnDef {
  name: string;
  type: "text" | "integer" | "real" | "blob";
  mode?: "boolean" | "timestamp_ms" | "number" | "json";
  isPrimaryKey: boolean;
  isAutoIncrement: boolean;
  isNotNull: boolean;
  hasDefault: boolean;
  isForeignKey: boolean;
}

export interface ParsedSchema {
  variableName: string;   // e.g. textTable
  tableName: string;      // e.g. text
  entityName: string;     // e.g. Text  (PascalCase)
  entityNameLower: string; // e.g. text (camelCase)
  columns: ColumnDef[];
  formColumns: ColumnDef[];    // columns that appear in create/edit forms
  displayColumns: ColumnDef[]; // columns shown in the list table
}

// Fields that are never shown in forms or list tables
const SYSTEM_FIELDS = new Set(["id", "idUser", "createdAt", "updatedAt"]);

function toPascalCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function toCamelCase(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function parseSchema(input: string): ParsedSchema {
  // Extract table variable name and table name
  const tableMatch = input.match(
    /export\s+const\s+(\w+)\s*=\s*sqliteTable\(\s*["'](\w+)["']/
  );
  if (!tableMatch) {
    throw new Error("Could not find sqliteTable declaration in the schema.");
  }

  const variableName = tableMatch[1]; // e.g. textTable
  const tableName = tableMatch[2];    // e.g. text

  const entityName = toPascalCase(tableName);
  const entityNameLower = toCamelCase(tableName);

  // Extract the body between the first { and the last matching }
  const braceStart = input.indexOf("{", input.indexOf("sqliteTable"));
  const braceEnd = input.lastIndexOf("});");
  if (braceStart === -1 || braceEnd === -1) {
    throw new Error("Could not parse column block from schema.");
  }

  const bodyRaw = input.slice(braceStart + 1, braceEnd);

  const columns: ColumnDef[] = [];

  // Each column is a line like:  name : text("name").notNull(),
  // We split on newlines and process each non-empty line
  const lines = bodyRaw.split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("//")) continue;

    // Match:  columnName : <definition>,
    const colMatch = line.match(/^(\w+)\s*:/);
    if (!colMatch) continue;

    const name = colMatch[1];
    const def = line.slice(line.indexOf(":") + 1);

    const col: ColumnDef = {
      name,
      type: "text",
      isPrimaryKey: false,
      isAutoIncrement: false,
      isNotNull: false,
      hasDefault: false,
      isForeignKey: false,
    };

    // Determine base type
    if (/\binteger\b/.test(def)) col.type = "integer";
    else if (/\breal\b/.test(def)) col.type = "real";
    else if (/\bblob\b/.test(def)) col.type = "blob";
    else col.type = "text";

    // Determine mode
    const modeMatch = def.match(/mode\s*:\s*["'](\w+)["']/);
    if (modeMatch) {
      const m = modeMatch[1];
      if (m === "boolean" || m === "timestamp_ms" || m === "number" || m === "json") {
        col.mode = m;
      }
    }

    col.isPrimaryKey = /\.primaryKey\(/.test(def);
    col.isAutoIncrement = /autoIncrement\s*:\s*true/.test(def);
    col.isNotNull = /\.notNull\(\)/.test(def);
    col.hasDefault = /\.default\(/.test(def);
    col.isForeignKey = /\.references\(/.test(def);

    columns.push(col);
  }

  // formColumns: exclude system fields and PK auto-increments
  const formColumns = columns.filter(
    (c) =>
      !SYSTEM_FIELDS.has(c.name) &&
      !(c.isPrimaryKey && c.isAutoIncrement)
  );

  // displayColumns: text + boolean integers + plain non-FK integers; exclude timestamps and system fields
  const displayColumns = columns.filter((c) => {
    if (SYSTEM_FIELDS.has(c.name)) return false;
    if (c.isPrimaryKey && c.isAutoIncrement) return false;
    if (c.mode === "timestamp_ms") return false;
    if (c.isForeignKey) return false;
    return true;
  });

  return {
    variableName,
    tableName,
    entityName,
    entityNameLower,
    columns,
    formColumns,
    displayColumns,
  };
}
