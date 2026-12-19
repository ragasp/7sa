#!/usr/bin/env node
/**
 * 7SA knowledge-base ingest.
 *   node ingest.mjs --file /downloads/book.pdf --book "كيميا جزء 1" [--replace] [--max 40]
 *
 * Text per page -> chunks -> embeddings (Workers AI bge-m3 via our own /api/embed)
 * -> cls_kb_chunks in Supabase (pgvector).
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, def = null) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes('--' + name);

const FILE = arg('file');
const BOOK = arg('book');
if (!FILE || !BOOK) {
  console.error('usage: --file <pdf> --book "<name>" [--replace] [--max N]');
  process.exit(1);
}

const ENV = process.env;
const SUPABASE_URL = ENV.SUPABASE_URL;
const SERVICE = ENV.SUPABASE_SERVICE_ROLE_KEY;
const SITE = ENV.SITE_URL || 'https://hessaty-class.pages.dev';
const KB_KEY = ENV.KB_KEY;
if (!SUPABASE_URL || !SERVICE || !KB_KEY) {
  console.error('missing env (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / KB_KEY)');
  process.exit(1);
}

const CHUNK = 900;
const OVERLAP = 150;

function chunkText(text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const out = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + CHUNK);
    if (end < clean.length) {
      const stop = clean.lastIndexOf('.', end);
      const stop2 = clean.lastIndexOf('؟', end);
      const cut = Math.max(stop, stop2);
      if (cut > start + CHUNK * 0.5) end = cut + 1;
    }
    out.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = Math.max(end - OVERLAP, start + 1);
  }
  return out.filter((c) => c.length > 60);
}

async function embedBatch(texts) {
  const res = await fetch(`${SITE}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-kb-key': KB_KEY },
    body: JSON.stringify({ texts }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.vectors) throw new Error('embed failed: ' + JSON.stringify(body).slice(0, 200));
  return body.vectors;
}

async function insert(rows) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/cls_kb_chunks`, {
    method: 'POST',
    headers: {
      apikey: SERVICE,
      Authorization: `Bearer ${SERVICE}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) throw new Error('insert failed: ' + (await res.text()).slice(0, 300));
}

async function clearBook() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/cls_kb_chunks?book=eq.${encodeURIComponent(BOOK)}`, {
    method: 'DELETE',
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  });
  if (!res.ok) throw new Error('clear failed: ' + (await res.text()).slice(0, 200));
}

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(fs.readFileSync(FILE));
const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
const maxPages = Number(arg('max', doc.numPages));
console.log(`book="${BOOK}" pages=${doc.numPages} (doing ${Math.min(maxPages, doc.numPages)})`);

if (flag('replace')) {
  await clearBook();
  console.log('cleared previous rows for this book');
}

let total = 0;
let batch = [];
let batchMeta = [];

for (let p = 1; p <= Math.min(maxPages, doc.numPages); p++) {
  const page = await doc.getPage(p);
  const content = await page.getTextContent();
  const text = content.items.map((i) => i.str).join(' ');
  const chunks = chunkText(text);
  chunks.forEach((c, i) => {
    batch.push(c);
    batchMeta.push({ page: p, chunk_no: i });
  });

  while (batch.length >= 20) {
    const slice = batch.slice(0, 20);
    const meta = batchMeta.slice(0, 20);
    batch = batch.slice(20);
    batchMeta = batchMeta.slice(20);
    const vectors = await embedBatch(slice);
    const rows = slice.map((content, k) => ({
      book: BOOK,
      page: meta[k].page,
      chunk_no: meta[k].chunk_no,
      content,
      embedding: `[${vectors[k].join(',')}]`,
    }));
    await insert(rows);
    total += rows.length;
    if (total % 100 === 0) console.log('  inserted', total);
  }
  if (p % 20 === 0) console.log(`  page ${p}/${Math.min(maxPages, doc.numPages)} · chunks ${total}`);
}

if (batch.length) {
  const vectors = await embedBatch(batch);
  const rows = batch.map((content, k) => ({
    book: BOOK,
    page: batchMeta[k].page,
    chunk_no: batchMeta[k].chunk_no,
    content,
    embedding: `[${vectors[k].join(',')}]`,
  }));
  await insert(rows);
  total += rows.length;
}

console.log(`done: ${total} chunks from "${path.basename(FILE)}"`);
