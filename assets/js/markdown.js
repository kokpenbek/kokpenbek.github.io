(function (root) {
  'use strict';

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    if (!url || typeof url !== 'string') return '#';
    var trimmed = url.trim();
    if (
      /^https?:\/\//i.test(trimmed) ||
      /^mailto:/i.test(trimmed) ||
      trimmed.startsWith('/') ||
      trimmed.startsWith('./') ||
      trimmed.startsWith('../') ||
      trimmed.startsWith('#')
    ) {
      return trimmed;
    }
    return '#';
  }

  function slugify(text) {
    return String(text)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
  }

  function estimateReadingTime(text) {
    var words = String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    var mins = Math.max(1, Math.ceil(words / 200));
    return mins + ' min read';
  }

  function parseFrontmatter(raw) {
    var normalized = String(raw || '').replace(/\r\n/g, '\n');
    var meta = {
      title: 'Untitled',
      date: '',
      summary: '',
      tags: [],
      status: ''
    };

    if (!normalized.startsWith('---\n')) {
      return { meta: meta, body: normalized };
    }

    var endIdx = normalized.indexOf('\n---\n', 4);
    if (endIdx === -1) {
      if (normalized.endsWith('\n---')) {
        endIdx = normalized.length - 4;
      } else {
        return { meta: meta, body: normalized };
      }
    }

    var yamlBlock = normalized.slice(4, endIdx);
    var body = normalized.slice(endIdx + 5).replace(/^\n+/, '');

    yamlBlock.split('\n').forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      var colon = trimmed.indexOf(':');
      if (colon === -1) return;

      var key = trimmed.slice(0, colon).trim().toLowerCase();
      var val = trimmed.slice(colon + 1).trim();

      if (key === 'tags') {
        if (val.startsWith('[') && val.endsWith(']')) {
          val = val.slice(1, -1);
        }
        meta.tags = val
          .split(',')
          .map(function (t) {
            return t.trim().replace(/^["']|["']$/g, '').toLowerCase();
          })
          .filter(Boolean);
        return;
      }

      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }

      if (key === 'title' || key === 'date' || key === 'summary' || key === 'status') {
        meta[key] = val;
      } else {
        meta[key] = val;
      }
    });

    return { meta: meta, body: body };
  }

  var LANG_KEYWORDS = {
    python: new Set([
      'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
      'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for',
      'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None',
      'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try',
      'while', 'with', 'yield'
    ]),
    bash: new Set([
      'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done',
      'case', 'esac', 'in', 'function', 'export', 'local', 'readonly',
      'return', 'exit', 'sudo', 'echo', 'grep', 'awk', 'sed', 'curl',
      'tcpdump', 'tshark', 'nmap', 'python3', 'git'
    ]),
    c: new Set([
      'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do',
      'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if',
      'inline', 'int', 'long', 'register', 'return', 'short', 'signed',
      'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'unsigned',
      'void', 'volatile', 'while', 'NULL', 'uint8_t', 'uint16_t', 'uint32_t'
    ]),
    go: new Set([
      'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
      'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
      'map', 'package', 'range', 'return', 'select', 'struct', 'switch',
      'type', 'var', 'true', 'false', 'nil'
    ]),
    js: new Set([
      'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
      'default', 'delete', 'do', 'else', 'export', 'extends', 'false',
      'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
      'new', 'null', 'return', 'static', 'switch', 'this', 'throw', 'true',
      'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield'
    ]),
    http: new Set([
      'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'HTTP'
    ])
  };

  function normalizeLang(lang) {
    var l = String(lang || '').toLowerCase().trim();
    if (l === 'py') return 'python';
    if (l === 'sh' || l === 'shell' || l === 'zsh') return 'bash';
    if (l === 'javascript') return 'js';
    if (l === 'golang') return 'go';
    return l;
  }

  function highlightCode(rawCode, lang) {
    var norm = normalizeLang(lang);
    var keywords = LANG_KEYWORDS[norm] || null;

    if (norm === 'json') {
      return highlightJson(rawCode);
    }

    if (norm === 'http') {
      return highlightHttp(rawCode);
    }

    // Single-pass tokenizer over raw source code so HTML entities and spans never overlap.
    var pattern;
    if (norm === 'python' || norm === 'bash') {
      pattern = /(#[^\n]*)|("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_-]*\b)/g;
    } else if (norm === 'c' || norm === 'go' || norm === 'js') {
      pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`)|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
    } else {
      return escapeHtml(rawCode);
    }

    var out = '';
    var lastIndex = 0;
    var match;

    while ((match = pattern.exec(rawCode)) !== null) {
      if (match.index > lastIndex) {
        out += escapeHtml(rawCode.slice(lastIndex, match.index));
      }

      var full = match[0];
      if (match[1]) {
        out += '<span class="tok-com">' + escapeHtml(full) + '</span>';
      } else if (match[2]) {
        out += '<span class="tok-str">' + escapeHtml(full) + '</span>';
      } else if (match[3]) {
        out += '<span class="tok-num">' + escapeHtml(full) + '</span>';
      } else if (match[4]) {
        if (keywords && keywords.has(full)) {
          out += '<span class="tok-kw">' + escapeHtml(full) + '</span>';
        } else {
          out += escapeHtml(full);
        }
      }

      lastIndex = pattern.lastIndex;
    }

    if (lastIndex < rawCode.length) {
      out += escapeHtml(rawCode.slice(lastIndex));
    }

    return out;
  }

  function highlightJson(rawCode) {
    var pattern = /("(?:\\[\s\S]|[^"\\])*")(\s*:)?|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/g;
    var out = '';
    var lastIndex = 0;
    var match;

    while ((match = pattern.exec(rawCode)) !== null) {
      if (match.index > lastIndex) {
        out += escapeHtml(rawCode.slice(lastIndex, match.index));
      }

      if (match[1] && match[2]) {
        out += '<span class="tok-key">' + escapeHtml(match[1]) + '</span>' + escapeHtml(match[2]);
      } else if (match[1]) {
        out += '<span class="tok-str">' + escapeHtml(match[1]) + '</span>';
      } else if (match[3]) {
        out += '<span class="tok-kw">' + escapeHtml(match[3]) + '</span>';
      } else if (match[4]) {
        out += '<span class="tok-num">' + escapeHtml(match[4]) + '</span>';
      }

      lastIndex = pattern.lastIndex;
    }

    if (lastIndex < rawCode.length) {
      out += escapeHtml(rawCode.slice(lastIndex));
    }

    return out;
  }

  function highlightHttp(rawCode) {
    return rawCode
      .split('\n')
      .map(function (line, idx) {
        if (idx === 0) {
          var reqMatch = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(\s+)(\S+)(\s+)(HTTP\/[0-9.]+)/.exec(line);
          if (reqMatch) {
            return (
              '<span class="tok-kw">' + escapeHtml(reqMatch[1]) + '</span>' +
              escapeHtml(reqMatch[2]) +
              '<span class="tok-str">' + escapeHtml(reqMatch[3]) + '</span>' +
              escapeHtml(reqMatch[4]) +
              '<span class="tok-num">' + escapeHtml(reqMatch[5]) + '</span>'
            );
          }
          var resMatch = /^(HTTP\/[0-9.]+)(\s+)(\d{3})(.*)$/.exec(line);
          if (resMatch) {
            return (
              '<span class="tok-kw">' + escapeHtml(resMatch[1]) + '</span>' +
              escapeHtml(resMatch[2]) +
              '<span class="tok-num">' + escapeHtml(resMatch[3]) + '</span>' +
              escapeHtml(resMatch[4])
            );
          }
        }
        var headerMatch = /^([A-Za-z0-9-]+)(:)(\s*)(.*)$/.exec(line);
        if (headerMatch) {
          return (
            '<span class="tok-key">' + escapeHtml(headerMatch[1]) + '</span>' +
            escapeHtml(headerMatch[2] + headerMatch[3]) +
            escapeHtml(headerMatch[4])
          );
        }
        return escapeHtml(line);
      })
      .join('\n');
  }

  function renderInline(text) {
    var inlineCodes = [];
    var withTokens = String(text || '').replace(/`([^`\n]+)`/g, function (_, code) {
      var idx = inlineCodes.length;
      inlineCodes.push('<code>' + escapeHtml(code) + '</code>');
      return '\x00IC' + idx + '\x00';
    });

    var escaped = escapeHtml(withTokens);

    // Images: ![alt](url)
    escaped = escaped.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, url) {
      return '<img src="' + escapeHtml(sanitizeUrl(url)) + '" alt="' + alt + '" loading="lazy">';
    });

    // Links: [label](url)
    escaped = escaped.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      var safeUrl = sanitizeUrl(url);
      var external = /^https?:\/\//i.test(safeUrl)
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      return '<a href="' + escapeHtml(safeUrl) + '"' + external + '>' + label + '</a>';
    });

    // Bold, strikethrough, italic (word-bounded underscores preserve snake_case)
    escaped = escaped.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    escaped = escaped.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    escaped = escaped.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    escaped = escaped.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    escaped = escaped.replace(
      /(^|[^A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9_])/g,
      '$1<em>$2</em>'
    );

    return escaped.replace(/\x00IC(\d+)\x00/g, function (_, idx) {
      return inlineCodes[Number(idx)] || '';
    });
  }

  function isTableRow(line) {
    var t = line.trim();
    return t.startsWith('|') && t.includes('|', 1);
  }

  function isTableSeparator(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    if (!t) return false;
    var cells = t.split('|');
    return cells.every(function (cell) {
      return /^\s*:?-{3,}:?\s*$/.test(cell);
    });
  }

  function splitTableCells(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function (c) {
      return c.trim();
    });
  }

  function renderBlocks(text, codeBlocks) {
    var lines = text.split('\n');
    var html = [];
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      // Placeholder for extracted fenced code block
      var cbMatch = /^\x00CB(\d+)\x00$/.exec(trimmed);
      if (cbMatch) {
        html.push(codeBlocks[Number(cbMatch[1])] || '');
        i += 1;
        continue;
      }

      // Horizontal rule
      if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        html.push('<hr>');
        i += 1;
        continue;
      }

      // Headings
      var headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
      if (headingMatch) {
        var level = headingMatch[1].length;
        var headingText = headingMatch[2];
        var id = slugify(headingText);
        html.push(
          '<h' + level + ' id="' + escapeHtml(id) + '">' +
            renderInline(headingText) +
          '</h' + level + '>'
        );
        i += 1;
        continue;
      }

      // Blockquote
      if (/^>\s?/.test(trimmed)) {
        var quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        html.push('<blockquote>' + renderBlocks(quoteLines.join('\n'), codeBlocks) + '</blockquote>');
        continue;
      }

      // GFM Table
      if (
        i + 1 < lines.length &&
        isTableRow(lines[i]) &&
        isTableSeparator(lines[i + 1])
      ) {
        var headers = splitTableCells(lines[i]);
        i += 2;
        var rows = [];
        while (i < lines.length && isTableRow(lines[i]) && lines[i].trim() !== '') {
          rows.push(splitTableCells(lines[i]));
          i += 1;
        }
        var tableHtml = '<div class="table-wrap"><table><thead><tr>';
        headers.forEach(function (h) {
          tableHtml += '<th>' + renderInline(h) + '</th>';
        });
        tableHtml += '</tr></thead><tbody>';
        rows.forEach(function (row) {
          tableHtml += '<tr>';
          headers.forEach(function (_, colIdx) {
            tableHtml += '<td>' + renderInline(row[colIdx] || '') + '</td>';
          });
          tableHtml += '</tr>';
        });
        tableHtml += '</tbody></table></div>';
        html.push(tableHtml);
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        var ulItems = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          ulItems.push('<li>' + renderInline(lines[i].trim().replace(/^[-*+]\s+/, '')) + '</li>');
          i += 1;
        }
        html.push('<ul>' + ulItems.join('') + '</ul>');
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        var olItems = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          olItems.push('<li>' + renderInline(lines[i].trim().replace(/^\d+\.\s+/, '')) + '</li>');
          i += 1;
        }
        html.push('<ol>' + olItems.join('') + '</ol>');
        continue;
      }

      // Paragraph
      var paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^\x00CB\d+\x00$/.test(lines[i].trim()) &&
        !/^#{1,6}\s+/.test(lines[i].trim()) &&
        !/^>\s?/.test(lines[i].trim()) &&
        !/^[-*+]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim()) &&
        !/^(?:-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
        !(i + 1 < lines.length && isTableRow(lines[i]) && isTableSeparator(lines[i + 1]))
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }

      if (paraLines.length > 0) {
        html.push('<p>' + renderInline(paraLines.join(' ')) + '</p>');
      } else {
        i += 1;
      }
    }

    return html.join('\n');
  }

  function renderMarkdown(md) {
    var clean = String(md || '').replace(/\x00/g, '').replace(/\r\n/g, '\n');
    var codeBlocks = [];

    var withCodeTokens = clean.replace(
      /```([A-Za-z0-9_-]*)\n([\s\S]*?)```/g,
      function (_, lang, code) {
        var idx = codeBlocks.length;
        var cleanLang = (lang || 'text').trim();
        var trimmedCode = code.replace(/\n$/, '');
        var highlighted = highlightCode(trimmedCode, cleanLang);

        codeBlocks.push(
          '<div class="code-block">' +
            '<div class="code-header">' +
              '<span>' + escapeHtml(cleanLang) + '</span>' +
              '<button class="copy-btn" type="button" data-copy-code>Copy</button>' +
            '</div>' +
            '<pre><code>' + highlighted + '</code></pre>' +
          '</div>'
        );

        return '\n\x00CB' + idx + '\x00\n';
      }
    );

    return renderBlocks(withCodeTokens, codeBlocks);
  }

  var api = {
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    parseFrontmatter: parseFrontmatter,
    renderMarkdown: renderMarkdown,
    estimateReadingTime: estimateReadingTime
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.MarkdownEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
