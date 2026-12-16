import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

const parseError = (message) => {
  const error = new Error(message);
  error.status = 400;
  return error;
};

function decodeXml(value) {
  return String(value)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function textsOf(xml, tag) {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  return [...String(xml).matchAll(pattern)].map((match) => decodeXml(match[1]));
}

async function openZip(base64) {
  try {
    return await JSZip.loadAsync(Buffer.from(base64, 'base64'));
  } catch {
    throw parseError('无法读取文件：文件不是有效的 Office 文档，可能已损坏或被加密。');
  }
}

async function readZipText(zip, name, label) {
  const file = zip.file(name);
  if (!file) throw parseError(`无法读取${label}内容：文件结构不完整。`);
  return file.async('string');
}

async function extractDocx(base64) {
  const zip = await openZip(base64);
  const xml = await readZipText(zip, 'word/document.xml', ' Word ');
  const paragraphs = xml
    .split(/<\/w:p>/i)
    .map((block) =>
      textsOf(block, 'w:t')
        .join('')
        .replace(/\u000b/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  return paragraphs.join('\n');
}

async function extractPptx(base64) {
  const zip = await openZip(base64);
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => Number(a.match(/slide(\d+)\.xml/i)[1]) - Number(b.match(/slide(\d+)\.xml/i)[1]));
  if (!slides.length) throw parseError('无法读取 PPT 内容：文件结构不完整。');
  const out = [];
  for (const name of slides) {
    const index = Number(name.match(/slide(\d+)\.xml/i)[1]);
    const xml = await zip.file(name).async('string');
    const paragraphs = xml
      .split(/<\/a:p>/i)
      .map((block) => textsOf(block, 'a:t').join('').replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);
    if (paragraphs.length) out.push(`[Slide ${index}] ${paragraphs.join(' ')}`);
  }
  return out.join('\n\n');
}

export async function extractOffice(base64, ext) {
  return ext === 'docx' ? extractDocx(base64) : extractPptx(base64);
}

let pdfjsPromise = null;
const loadPdfjs = () => {
  pdfjsPromise ||= import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
};

export async function extractPdf(base64) {
  const buffer = Buffer.from(base64, 'base64');
  try {
    const pdfjs = await loadPdfjs();
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: false,
      isEvalSupported: false,
    }).promise;
    try {
      const pages = [];
      for (let index = 1; index <= doc.numPages; index += 1) {
        const page = await doc.getPage(index);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => item.str).join(' '));
      }
      const merged = pages.join('\n\n').replace(/[ \t]+/g, ' ').trim();
      if (merged) return merged;
    } finally {
      try {
        await doc.destroy();
      } catch {
        /* ignore cleanup errors */
      }
    }
  } catch {
    /* fall back to pdftotext when available */
  }

  const tmp = path.join(os.tmpdir(), `scholarflow-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
  fs.writeFileSync(tmp, buffer);
  try {
    const { stdout } = await execFileAsync('pdftotext', ['-layout', tmp, '-'], {
      timeout: 30000,
      maxBuffer: 32 * 1024 * 1024,
    });
    if (stdout.trim()) return stdout;
  } catch {
    /* no pdftotext or unreadable pdf */
  } finally {
    fs.unlink(tmp, () => {});
  }
  throw parseError('无法从 PDF 提取文字：文件可能是扫描版、加密或已损坏。请上传可复制文字的 PDF，或直接粘贴文本。');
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
