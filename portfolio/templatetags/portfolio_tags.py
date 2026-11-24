"""Small template helpers: responsive screenshots and icons from the inline SVG sprite."""

from django import template
from django.templatetags.static import static
from django.utils.html import format_html

register = template.Library()


@register.filter
def get_item(mapping, key):
    return mapping.get(key, {}) if hasattr(mapping, "get") else {}


@register.simple_tag
def srcset(item: dict) -> str:
    """'…/shot-800.webp 800w, …/shot-1600.webp 1600w' for a gallery item."""
    if item.get("url"):
        return item["url"]
    src = item["src"]
    return ", ".join("{} {}w".format(static(f"{src}-{w}.webp"), w) for w in item.get("widths", []))


@register.simple_tag
def img_src(item: dict, size: str = "small") -> str:
    if item.get("url"):
        return item["url"]
    widths = item.get("widths") or [0]
    width = widths[0] if size == "small" else widths[-1]
    return static(f"{item['src']}-{width}.webp")


@register.simple_tag
def icon(name: str, size: int = 18, label: str = ""):
    """An icon from templates/partials/icons.html (Lucide icon set, brand marks from Simple Icons)."""
    if label:
        return format_html('<svg class="icon" width="{0}" height="{0}" role="img" aria-label="{2}"><use href="#i-{1}"></use></svg>',
                           size, name, label)
    return format_html('<svg class="icon" width="{0}" height="{0}" aria-hidden="true" focusable="false"><use href="#i-{1}"></use></svg>',
                       size, name)
