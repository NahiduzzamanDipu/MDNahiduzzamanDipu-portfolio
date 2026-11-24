"""
Lexical retrieval over the knowledge base (BM25 with a keyword boost).

The corpus is a few dozen short chunks, so a dependency-free BM25 is both
faster and easier to reason about than an embedding index: no model download,
no vector store, deterministic ranking, and it runs identically with or
without an LLM key. If the corpus ever grows past a few hundred chunks, swap
this module for an embedding retriever — nothing else needs to change.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass

from .knowledge import Chunk

STOP_WORDS = frozenset(
    """a an the is are was were be been am do does did of to in on for with at by from as into it its this that these
    those he him his she her you your yours me my i we our and or but if then so can could would should will shall
    may might must what whats which who whom how when where there here have has had having tell give show please
    hey hi hello dipu nahiduzzaman md any some much many more most very just also about than too not no yes one
    get got make made know let us them they their s t re ve ll d m""".split()
)

# Query-side expansions for common shorthand and near-synonyms.
SYNONYMS = {
    "cv": ["computer", "vision"],
    "ml": ["machine", "learning"],
    "dl": ["deep", "learning"],
    "ai": ["artificial", "intelligence", "machine", "learning"],
    "resume": ["cv", "résumé"],
    "repo": ["repository", "github"],
    "repos": ["repositories", "github"],
    "pos": ["point", "sale", "odell"],
    "odell": ["o", "dell", "pos"],
    "thesis": ["pothpradarshak", "research"],
    "blind": ["visually", "impaired"],
    "safety": ["citizencare"],
    "crime": ["citizencare"],
    "torch": ["pytorch"],
    "tf": ["tensorflow"],
    "sklearn": ["scikit", "learn"],
    "recruit": ["hire"],
    "employ": ["hire"],
    "salary": ["availability"],
    "accuracy": ["map", "precision", "recall", "results"],
    "tech": ["technology", "stack", "skills"],
    "technologies": ["stack", "skills"],
}

K1, B = 1.4, 0.6
KEYWORD_BOOST = 2.2
TITLE_BOOST = 1.6


def tokenize(text: str) -> list[str]:
    text = text.lower().replace("’", "'")
    text = re.sub(r"'s\b", "", text)
    return [t for t in re.findall(r"[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]", text) if t not in STOP_WORDS]


def expand(tokens: list[str]) -> list[str]:
    out = list(tokens)
    for t in tokens:
        out += SYNONYMS.get(t, [])
        if t.endswith("s") and len(t) > 4:
            out.append(t[:-1])  # crude singular: "projects" → "project"
    return list(dict.fromkeys(out))


@dataclass
class Hit:
    chunk: Chunk
    score: float
    matched: int  # how many distinct query tokens this chunk matched


class Index:
    def __init__(self, chunks: list[Chunk]):
        self.chunks = chunks
        self.body = [tokenize(c.text) for c in chunks]
        self.kw = [set(tokenize(" ".join(c.keywords))) | {k.lower() for k in c.keywords} for c in chunks]
        self.title = [set(tokenize(c.title)) for c in chunks]
        self.tf = []
        df: dict[str, int] = {}
        for i, toks in enumerate(self.body):
            counts: dict[str, int] = {}
            for t in toks:
                counts[t] = counts.get(t, 0) + 1
            self.tf.append(counts)
            for t in set(counts) | self.kw[i] | self.title[i]:
                df[t] = df.get(t, 0) + 1
        n = max(1, len(chunks))
        self.idf = {t: math.log(1 + (n - d + 0.5) / (d + 0.5)) for t, d in df.items()}
        self.avg_len = sum(len(b) for b in self.body) / n if chunks else 0.0
        self.vocab = set(self.idf)

    def search(self, query: str, k: int = 6, focus_project: str = "") -> list[Hit]:
        tokens = expand(tokenize(query))
        if not tokens:
            return []
        hits = []
        for i, chunk in enumerate(self.chunks):
            score, matched = 0.0, 0
            length_norm = 1 - B + B * (len(self.body[i]) / (self.avg_len or 1))
            for t in tokens:
                idf = self.idf.get(t)
                if idf is None:
                    continue
                part = 0.0
                tf = self.tf[i].get(t, 0)
                if tf:
                    part += idf * (tf * (K1 + 1)) / (tf + K1 * length_norm)
                if t in self.kw[i]:
                    part += idf * KEYWORD_BOOST
                if t in self.title[i]:
                    part += idf * TITLE_BOOST
                if part:
                    score += part
                    matched += 1
            if not matched:
                continue
            # A follow-up ("what were the results?") should stay on the project being discussed.
            if focus_project and chunk.project == focus_project:
                score *= 1.35
            hits.append(Hit(chunk, score, matched))
        hits.sort(key=lambda h: h.score, reverse=True)
        return hits[:k]

    def coverage(self, query: str) -> float:
        """Share of the question's meaningful words the knowledge base knows at all."""
        tokens = tokenize(query)
        if not tokens:
            return 0.0
        known = sum(1 for t in tokens if t in self.vocab or any(s in self.vocab for s in SYNONYMS.get(t, [])))
        return known / len(tokens)
