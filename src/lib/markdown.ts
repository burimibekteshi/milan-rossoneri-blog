import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocHeading[];
  wordCount: number;
  readingTimeMinutes: number;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function renderSeoMarkdown(markdown: string): RenderedMarkdown {
  const source = markdown || '';
  const toc: TocHeading[] = [];
  const usedIds = new Map<string, number>();

  const rawHtml = marked.parse(source, {
    async: false,
    gfm: true,
    breaks: false,
  }) as string;

  // Inject deterministic IDs into h2 and h3 elements for Table of Contents jump links
  const htmlWithIds = rawHtml.replace(
    /<h([23])>(.*?)<\/h\1>/gi,
    (_match, levelStr: string, innerHtml: string) => {
      const level = Number(levelStr) as 2 | 3;
      const plainText = innerHtml.replace(/<[^>]*>/g, '').trim();
      const baseId = slugifyHeading(plainText) || `section-${toc.length + 1}`;
      const count = usedIds.get(baseId) ?? 0;
      usedIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
      toc.push({ id, text: plainText, level });
      return `<h${level} id="${id}">${innerHtml}</h${level}>`;
    }
  );

  const safeHtml = sanitizeHtml(htmlWithIds, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img',
      'h1',
      'h2',
      'h3',
      'h4',
      'figure',
      'figcaption',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'del',
      'ins',
      'mark',
    ]),
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      '*': ['id', 'class'],
      a: ['href', 'name', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'decoding'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href || '';
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        if (isExternal) {
          return {
            tagName,
            attribs: {
              ...attribs,
              target: '_blank',
              rel: attribs.rel || 'noopener noreferrer',
            },
          };
        }
        return { tagName, attribs };
      },
    },
  });

  const plainWords = source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()!-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const wordCount = plainWords.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 220));

  return {
    html: safeHtml,
    toc,
    wordCount,
    readingTimeMinutes,
  };
}
