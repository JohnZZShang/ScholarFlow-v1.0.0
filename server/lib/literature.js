const TOP_JOURNAL_PATTERNS = [
  /^nature/i, /^science$/i, /^cell$/i, /^the lancet/i, /^lancet/i, /new england journal/i,
  /^jama/i, /^bmj$/i, /^pnas$/i, /proceedings of the national academy/i, /^physical review letters$/i,
  /^nature (communications|medicine|methods|machine intelligence|physics|materials|biotechnology|neuroscience|human behaviour|chemistry|energy|climate change|sustainability|food|plants|genetics|immunology|cell biology|structural)/i,
  /^science (advances|immunology|robotics|translational medicine|signaling)/i,
  /^cell (reports|stem cell|metabolism|host)/i,
  /^ieee transactions/i, /^acm (computing surveys|transactions)/i, /^journal of machine learning research/i,
  /^annals of internal medicine$/i, /^circulation$/i, /^european heart journal$/i, /^gut$/i,
  /^psychological bulletin$/i, /^annual review of/i, /^chemical reviews$/i, /^accounts of chemical research$/i,
];

function isTopJournal(name) {
  return Boolean(name) && TOP_JOURNAL_PATTERNS.some((re) => re.test(name.trim()));
}

function cleanDoi(doi) {
  return String(doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
}

async function fetchJson(url, timeout = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'ScholarFlow/1.0 (mailto:demo@scholarflow.local)' },
    });
    if (!res.ok) throw new Error(`文献服务返回 ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function searchCrossref(query, limit) {
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&rows=${Math.min(limit * 2, 30)}&select=DOI,title,author,container-title,issued,is-referenced-by-count,type,abstract&mailto=demo@scholarflow.local`;
  const data = await fetchJson(url);
  const items = data?.message?.items || [];
  return items
    .filter((item) => ['journal-article', 'proceedings-article', 'posted-content'].includes(item.type))
    .map((item) => {
      const authors = (item.author || []).map((a) => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean);
      const journal = item['container-title']?.[0] || '';
      return {
        title: item.title?.[0] || '(无标题)',
        authors: authors.length > 3 ? `${authors.slice(0, 3).join(', ')} 等` : authors.join(', '),
        journal,
        year: item.issued?.['date-parts']?.[0]?.[0] || null,
        citations: item['is-referenced-by-count'] || 0,
        doi: cleanDoi(item.DOI),
        url: item.DOI ? `https://doi.org/${cleanDoi(item.DOI)}` : '',
        abstract: String(item.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 320),
        tier: isTopJournal(journal) ? '顶刊' : '',
        source: 'Crossref',
      };
    })
    .slice(0, limit);
}

async function searchOpenAlex(query, limit) {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${limit}&mailto=demo@scholarflow.local`;
  const data = await fetchJson(url);
  return (data?.results || []).map((item) => {
    const journal = item.primary_location?.source?.display_name || '';
    const authors = (item.authorships || []).map((a) => a.author?.display_name).filter(Boolean);
    return {
      title: item.title || '(无标题)',
      authors: authors.length > 3 ? `${authors.slice(0, 3).join(', ')} 等` : authors.join(', '),
      journal,
      year: item.publication_year || null,
      citations: item.cited_by_count || 0,
      doi: cleanDoi(item.doi),
      url: item.doi || item.id || '',
      abstract: '',
      tier: isTopJournal(journal) ? '顶刊' : '',
      source: 'OpenAlex',
    };
  });
}

async function searchPubMed(query, limit) {
  const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
  const search = await fetchJson(`${base}/esearch.fcgi?db=pubmed&retmode=json&retmax=${limit}&term=${encodeURIComponent(query)}`);
  const ids = search?.esearchresult?.idlist || [];
  if (!ids.length) return [];
  const summary = await fetchJson(`${base}/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`);
  const result = summary?.result || {};
  return ids
    .map((id) => result[id])
    .filter(Boolean)
    .map((item) => ({
      title: item.title || '(无标题)',
      authors: (item.authors || []).slice(0, 3).map((a) => a.name).join(', '),
      journal: item.fulljournalname || item.source || '',
      year: Number((item.pubdate || '').slice(0, 4)) || null,
      citations: 0,
      doi: (item.articleids || []).find((a) => a.idtype === 'doi')?.value || '',
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      abstract: '',
      tier: isTopJournal(item.fulljournalname || item.source) ? '顶刊' : '',
      source: 'PubMed',
    }));
}

export async function searchLiterature(query, { source = 'crossref', limit = 8 } = {}) {
  if (!query || !query.trim()) throw new Error('请输入检索关键词');
  const q = query.trim();
  if (source === 'openalex') return searchOpenAlex(q, limit);
  if (source === 'pubmed') return searchPubMed(q, limit);
  return searchCrossref(q, limit);
}
