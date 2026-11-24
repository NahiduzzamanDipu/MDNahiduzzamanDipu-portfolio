"""Small, safe Markdown renderer for portfolio articles (no raw HTML support)."""
import html
import re
from urllib.parse import urlsplit


LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")


def _inline(source):
    links = []

    def link(match):
        target = match.group(2).strip()
        parsed = urlsplit(target)
        safe_relative = target.startswith("#") or (target.startswith("/") and not target.startswith("//"))
        if not safe_relative and (parsed.scheme not in {"https", "http", "mailto"} or
                                  (parsed.scheme != "mailto" and not parsed.netloc)):
            return match.group(0)
        token = f"@@LINK{len(links)}@@"
        links.append(f'<a href="{html.escape(target, quote=True)}" rel="noopener noreferrer">{html.escape(match.group(1))}</a>')
        return token

    source = LINK.sub(link, source)
    source = html.escape(source, quote=False)
    code = []

    def inline_code(match):
        token = f"@@CODE{len(code)}@@"
        code.append(f"<code>{match.group(1)}</code>")
        return token

    source = re.sub(r"`([^`]+)`", inline_code, source)
    source = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", source)
    source = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", source)
    for i, value in enumerate(code):
        source = source.replace(f"@@CODE{i}@@", value)
    for i, value in enumerate(links):
        source = source.replace(f"@@LINK{i}@@", value)
    return source


def render_markdown(source):
    """Render a restrained Markdown subset. Raw HTML is always escaped."""
    lines = (source or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    output, paragraph, list_tag, fenced, code_lines = [], [], None, False, []

    def flush_paragraph():
        if paragraph:
            output.append("<p>" + "<br>\n".join(_inline(line) for line in paragraph) + "</p>")
            paragraph.clear()

    def close_list():
        nonlocal list_tag
        if list_tag:
            output.append(f"</{list_tag}>")
            list_tag = None

    for line in lines:
        if line.strip().startswith("```"):
            flush_paragraph()
            close_list()
            if fenced:
                output.append("<pre><code>" + html.escape("\n".join(code_lines)) + "</code></pre>")
                code_lines.clear()
                fenced = False
            else:
                fenced = True
            continue
        if fenced:
            code_lines.append(line)
            continue
        if not line.strip():
            flush_paragraph()
            close_list()
            continue
        heading = re.match(r"^(#{1,3})\s+(.+)$", line)
        if heading:
            flush_paragraph()
            close_list()
            level = len(heading.group(1))
            output.append(f"<h{level}>{_inline(heading.group(2))}</h{level}>")
            continue
        if re.match(r"^\s*(---+|\*\*\*+)\s*$", line):
            flush_paragraph()
            close_list()
            output.append("<hr>")
            continue
        item = re.match(r"^\s*(?:[-*+]\s+|\d+\.\s+)(.+)$", line)
        if item:
            flush_paragraph()
            ordered = bool(re.match(r"^\s*\d+\.\s+", line))
            wanted = "ol" if ordered else "ul"
            if list_tag != wanted:
                close_list()
                list_tag = wanted
                output.append(f"<{list_tag}>")
            output.append("<li>" + _inline(item.group(1)) + "</li>")
            continue
        close_list()
        paragraph.append(line)
    flush_paragraph()
    close_list()
    if fenced:
        output.append("<pre><code>" + html.escape("\n".join(code_lines)) + "</code></pre>")
    return "\n".join(output)
