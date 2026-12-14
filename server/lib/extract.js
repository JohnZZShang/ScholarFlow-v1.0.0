import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PY_PDF = `
import sys
try:
    from pypdf import PdfReader
except Exception:
    sys.exit(3)
reader = PdfReader(sys.argv[1])
out = []
for page in reader.pages:
    try:
        out.append(page.extract_text() or "")
    except Exception:
        out.append("")
sys.stdout.write("\\n\\n".join(out))
`;

const PY_DOCX = `
import sys
from docx import Document
doc = Document(sys.argv[1])
parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
for table in doc.tables:
    for row in table.rows:
        parts.append(" | ".join(c.text.strip() for c in row.cells))
sys.stdout.write("\\n".join(parts))
`;

const PY_PPTX = `
import sys
from pptx import Presentation
prs = Presentation(sys.argv[1])
out = []
for index, slide in enumerate(prs.slides, 1):
    texts = []
    for shape in slide.shapes:
        if shape.has_text_frame:
            text = shape.text_frame.text.strip()
            if text:
                texts.append(text)
    if texts:
        out.append("[Slide %d] %s" % (index, " ".join(texts)))
sys.stdout.write("\\n\\n".join(out))
`;

export async function extractOffice(base64, ext) {
  const script = ext === 'docx' ? PY_DOCX : PY_PPTX;
  const buffer = Buffer.from(base64, 'base64');
  const tmp = path.join(os.tmpdir(), `scholarflow-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
  fs.writeFileSync(tmp, buffer);
  try {
    const { stdout } = await execFileAsync('python3', ['-c', script, tmp], {
      timeout: 30000,
      maxBuffer: 32 * 1024 * 1024,
    });
    return stdout;
  } finally {
    fs.unlink(tmp, () => {});
  }
}

export async function extractPdf(base64) {
  const buffer = Buffer.from(base64, 'base64');
  const tmp = path.join(os.tmpdir(), `scholarflow-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
  fs.writeFileSync(tmp, buffer);
  try {
    try {
      const { stdout } = await execFileAsync('python3', ['-c', PY_PDF, tmp], {
        timeout: 30000,
        maxBuffer: 32 * 1024 * 1024,
      });
      if (stdout.trim().length > 20) return stdout;
    } catch {
      /* fall back to pdftotext */
    }
    const { stdout } = await execFileAsync('pdftotext', ['-layout', tmp, '-'], {
      timeout: 30000,
      maxBuffer: 32 * 1024 * 1024,
    });
    return stdout;
  } finally {
    fs.unlink(tmp, () => {});
  }
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ScholarFlow/1.0)' },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`抓取失败：HTTP ${res.status}`);
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const text = stripHtml(html).slice(0, 200000);
    return {
      title: titleMatch ? stripHtml(titleMatch[1]).trim().slice(0, 120) : new URL(url).hostname,
      text,
    };
  } finally {
    clearTimeout(timer);
  }
}
