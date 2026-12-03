// Test double (not shipped): a Supabase-js-shaped client that runs every query on the LOCAL PGlite database in globalThis.__pg
// (real PostgreSQL in WebAssembly, with the repository's migrations applied). Only the query shapes the code under test uses are
// supported; anything else throws, so a silent mismatch is impossible. Runs as the database superuser: row-level security is NOT
// exercised (the code under test always filters by user_id itself; RLS is covered by the migrations, not by this test).
const ident = (s) => '"' + String(s).replace(/"/g, '""') + '"';

function toJs(value) {
  if (value instanceof Date) return value.toISOString();
  return value;
}
function mapRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = toJs(v);
  return out;
}

function splitTop(cols) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of cols) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseSelect(cols) {
  const sel = [];
  const joins = [];
  const rels = {};
  for (const part of splitTop(cols || "*")) {
    const m = part.match(/^(\w+)(!inner)?\((.*)\)$/s);
    if (m) {
      const [, rel, inner, inside] = m;
      if (rel !== "products") throw new Error(`fake supabase: unsupported relation ${rel}`);
      const alias = `r_${rel}`;
      const fields = inside.split(",").map((s) => s.trim()).filter(Boolean);
      joins.push(`${inner ? "join" : "left join"} public.products ${alias} on ${alias}.id = t.product_id`);
      sel.push(`case when ${alias}.id is null then null else json_build_object(${fields.map((f) => `'${f}', ${alias}.${ident(f)}`).join(", ")}) end as ${ident(rel)}`);
      rels[rel] = alias;
    } else if (part === "*") sel.push("t.*");
    else sel.push(`t.${ident(part)}`);
  }
  return { sel: sel.join(", "), joins: joins.join(" "), rels };
}

function colRef(column, rels) {
  if (column.includes(".")) {
    const [rel, col] = column.split(".");
    if (!rels[rel]) throw new Error(`fake supabase: filter on ${column} without its join`);
    return `${rels[rel]}.${ident(col)}`;
  }
  return `t.${ident(column)}`;
}

function whereSql(filters, rels, params) {
  if (filters.length === 0) return "";
  const parts = filters.map(([column, op, value]) => {
    const col = colRef(column, rels);
    if (op === "is") return value === null ? `${col} is null` : `${col} is ${value ? "true" : "false"}`;
    if (op === "not is") return value === null ? `${col} is not null` : `${col} is not ${value ? "true" : "false"}`;
    if (op === "gt") {
      params.push(String(value));
      return `${col} > $${params.length}`; // typed by the column (uuid / timestamptz order, not text order)
    }
    if (typeof value === "boolean") return `${col} = ${value ? "true" : "false"}`;
    if (op === "in") {
      params.push(value.map(String));
      return `${col}::text = any($${params.length}::text[])`;
    }
    params.push(String(value));
    if (op === "ilike") return `${col}::text ilike $${params.length}`;
    return `${col}::text = $${params.length}::text`;
  });
  return ` where ${parts.join(" and ")}`;
}

async function run(sql, params) {
  globalThis.__fakeCalls?.push(sql.split(/\s+/).slice(0, 4).join(" "));
  try {
    const res = await globalThis.__pg.query(sql, params);
    return { rows: res.rows.map(mapRow), fields: res.fields, error: null };
  } catch (e) {
    return { rows: null, error: { code: e.code ?? "ERR", message: e.message } };
  }
}

class Query {
  constructor(table) {
    this.table = table;
    this.op = "select";
    this.cols = "*";
    this.returning = null;
    this.filters = [];
    this.orderBy = null;
    this.limitN = null;
    this.mode = "many";
  }
  select(cols = "*") {
    if (this.op === "select") this.cols = cols;
    else this.returning = cols;
    return this;
  }
  eq(c, v) { this.filters.push([c, "=", v]); return this; }
  is(c, v) { this.filters.push([c, "is", v]); return this; }
  ilike(c, v) { this.filters.push([c, "ilike", v]); return this; }
  in(c, v) { this.filters.push([c, "in", v]); return this; }
  gt(c, v) { this.filters.push([c, "gt", v]); return this; }
  not(c, op, v) {
    if (op !== "is") throw new Error(`fake supabase: unsupported not(${op})`);
    this.filters.push([c, "not is", v]);
    return this;
  }
  order(c, opts = {}) { this.orderBy = [c, opts.ascending !== false]; return this; }
  limit(n) { this.limitN = n; return this; }
  returns() { return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "one"; return this; }
  update(values) { this.op = "update"; this.values = values; return this; }
  upsert(rows, opts = {}) { this.op = "upsert"; this.rows = Array.isArray(rows) ? rows : [rows]; this.opts = opts; return this; }
  insert(rows) { this.op = "insert"; this.rows = Array.isArray(rows) ? rows : [rows]; this.opts = {}; return this; }
  then(resolve, reject) { return this.exec().then(resolve, reject); }

  shape(result) {
    if (result.error) return { data: null, error: result.error };
    const rows = result.rows;
    if (this.mode === "maybe") {
      if (rows.length > 1) return { data: null, error: { code: "PGRST116", message: "more than one row" } };
      return { data: rows[0] ?? null, error: null };
    }
    if (this.mode === "one") {
      if (rows.length !== 1) return { data: null, error: { code: "PGRST116", message: `expected one row, got ${rows.length}` } };
      return { data: rows[0], error: null };
    }
    return { data: rows, error: null };
  }

  async exec() {
    const params = [];
    if (this.op === "select") {
      const { sel, joins, rels } = parseSelect(this.cols);
      let sql = `select ${sel} from public.${ident(this.table)} t ${joins}${whereSql(this.filters, rels, params)}`;
      if (this.orderBy) sql += ` order by t.${ident(this.orderBy[0])} ${this.orderBy[1] ? "asc" : "desc"}`;
      if (this.limitN !== null) sql += ` limit ${Number(this.limitN)}`;
      return this.shape(await run(sql, params));
    }
    if (this.op === "update") {
      const sets = Object.entries(this.values).map(([k, v]) => {
        params.push(v);
        return `${ident(k)} = $${params.length}`;
      });
      const where = whereSql(this.filters, {}, params);
      const res = await run(`update public.${ident(this.table)} as t set ${sets.join(", ")}${where} returning *`, params);
      if (res.error) return { data: null, error: res.error };
      if (!this.returning) return { data: null, error: null };
      const keep = this.returning === "*" ? null : splitTop(this.returning);
      const rows = res.rows.map((r) => (keep ? Object.fromEntries(keep.map((k) => [k, r[k]])) : r));
      return this.shape({ rows, error: null });
    }
    if (this.op === "upsert" || this.op === "insert") {
      const keys = Object.keys(this.rows[0]);
      const tuples = this.rows.map((row) => `(${keys.map((k) => { params.push(row[k]); return `$${params.length}`; }).join(", ")})`);
      let sql = `insert into public.${ident(this.table)} (${keys.map(ident).join(", ")}) values ${tuples.join(", ")}`;
      if (this.op === "upsert") {
        if (!this.opts.ignoreDuplicates) throw new Error("fake supabase: only upsert with ignoreDuplicates is supported");
        sql += ` on conflict (${this.opts.onConflict.split(",").map((s) => ident(s.trim())).join(", ")}) do nothing`;
      }
      const res = await run(sql + " returning *", params);
      if (res.error) return { data: null, error: res.error };
      // 2026-12-03 (Budapest test): insert(...).select(cols) returns the inserted rows, like Supabase.
      if (!this.returning) return { data: null, error: null };
      const keep = this.returning === "*" ? null : splitTop(this.returning);
      return this.shape({ rows: res.rows.map((r) => (keep ? Object.fromEntries(keep.map((k) => [k, r[k]])) : r)), error: null });
    }
    throw new Error(`fake supabase: unsupported op ${this.op}`);
  }
}

class Rpc {
  constructor(fn, args) { this.fn = fn; this.args = args; this.mode = "many"; }
  single() { this.mode = "one"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  returns() { return this; }
  then(resolve, reject) { return this.exec().then(resolve, reject); }
  async exec() {
    const params = [];
    const named = Object.entries(this.args ?? {}).map(([k, v]) => {
      params.push(v);
      return `${ident(k)} => $${params.length}${Array.isArray(v) ? "::text[]" : ""}`;
    });
    const res = await run(`select * from public.${ident(this.fn)}(${named.join(", ")})`, params);
    if (res.error) return { data: null, error: res.error };
    // A scalar-returning function comes back as one column named after the function (Supabase returns the bare value).
    if (res.fields.length === 1 && res.fields[0].name === this.fn) return { data: res.rows[0]?.[this.fn] ?? null, error: null };
    if (this.mode === "one") return res.rows.length === 1 ? { data: res.rows[0], error: null } : { data: null, error: { code: "PGRST116", message: "not one row" } };
    if (this.mode === "maybe") return { data: res.rows[0] ?? null, error: null };
    return { data: res.rows, error: null };
  }
}

export function makeClient() {
  return {
    from: (table) => new Query(table),
    rpc: (fn, args) => {
      globalThis.__fakeCalls?.push(`rpc ${fn}`);
      return new Rpc(fn, args);
    },
    auth: {
      getUser: async () => ({ data: { user: globalThis.__authUser ?? null }, error: null }),
    },
  };
}
