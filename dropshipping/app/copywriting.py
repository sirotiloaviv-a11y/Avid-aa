"""Text helpers shared by the store builder and the creative studio.

Copy is templated from the title, the category and features the operator wrote
in ``notes`` as ``Features: a; b; c``. Everything else in ``notes`` is treated
as internal and never reaches customer-facing text. Templates claim nothing the
feed does not say: no invented reviews, sales counts or test results.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .models import CandidateProduct

_NOISE = re.compile(
    r"\b(free shipping|drop ?shipping|hot sale|best ?seller|new arrivals?|high quality|top quality"
    r"|wholesale|aliexpress|temu|factory price|on sale|20[12]\d( new)?)\b",
    re.IGNORECASE,
)
_SMALL_WORDS = {"a", "and", "for", "in", "of", "on", "or", "the", "to", "with"}


@dataclass(frozen=True)
class CategoryProfile:
    audience: str
    problem: str
    outcome: str
    interests: tuple[str, ...]


_PROFILES = {
    "auto": CategoryProfile("drivers and commuters", "A messy car makes every drive worse", "a tidier, calmer drive", ("Cars", "Road trips")),
    "beauty": CategoryProfile("people who enjoy a simple self-care routine", "Self-care is the first thing to go on a busy day", "a routine that is easy to keep", ("Skin care", "Self-care")),
    "electronics": CategoryProfile("people who like practical gadgets", "Too many gadgets create more hassle than they solve", "less hassle day to day", ("Gadgets", "Consumer electronics")),
    "fitness": CategoryProfile("people training at home", "Getting to the gym is half the battle", "a workout that fits your day", ("Physical fitness", "Home workouts")),
    "garden": CategoryProfile("home gardeners", "Garden jobs always take longer than planned", "more time enjoying the garden", ("Gardening", "Home improvement")),
    "home": CategoryProfile("people who like an organised home", "Small household annoyances add up", "a home that runs a little smoother", ("Home organization", "Interior design")),
    "kitchen": CategoryProfile("home cooks", "Prep and clean-up take longer than the cooking", "less time on kitchen chores", ("Cooking", "Meal preparation")),
    "office": CategoryProfile("people who work at a desk", "A cluttered desk makes it hard to focus", "a workspace that works for you", ("Remote work", "Productivity")),
    "pets": CategoryProfile("dog and cat owners", "Looking after a pet comes with daily mess and fuss", "easier everyday pet care", ("Dogs", "Cats", "Pet care")),
    "travel": CategoryProfile("frequent travellers", "Packing and travel days are stressful enough", "a smoother trip", ("Travel", "Backpacking")),
}  # fmt: skip
_DEFAULT_PROFILE = CategoryProfile(
    "online shoppers who like practical products", "Everyday tasks should not be this fiddly", "an easier day", ("Online shopping",)
)  # fmt: skip


def profile_for(category: str) -> CategoryProfile:
    return _PROFILES.get(category, _DEFAULT_PROFILE)


def clip_words(text: str, limit: int) -> str:
    """Shorten at a word boundary."""
    if len(text) <= limit:
        return text
    head = text[: limit + 1].rsplit(" ", 1)[0]
    return head[:limit].rstrip(" ,-|&")


def clean_title(raw: str) -> str:
    """Turn a keyword-stuffed supplier title into a storefront title."""
    text = "".join(" " if unicodedata.category(c) in {"So", "Sk", "Cs", "Cn"} else c for c in raw)
    text = _NOISE.sub(" ", text)
    text = re.sub(r"[!*#~|_/\[\]{}]+", " ", text)
    shouting = text.isupper()
    words: list[str] = []
    seen: set[str] = set()
    for word in text.split():
        key = word.lower()
        if not any(c.isalnum() for c in word) and word != "&":
            continue
        if key in seen and key not in _SMALL_WORDS:
            continue
        seen.add(key)
        if key in _SMALL_WORDS and words:
            words.append(key)
        elif shouting or word.islower():
            words.append(word[:1].upper() + word[1:].lower())
        else:
            words.append(word)  # keep "LED", "USB-C", "iPhone"
    return clip_words(" ".join(words), 70) or raw.strip()[:70]


def slugify(title: str, fallback: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    slug = slug if len(slug) <= 60 else slug[:61].rsplit("-", 1)[0][:60]
    # Non-Latin titles leave little or nothing behind.
    return slug if len(slug) >= 3 else re.sub(r"[^a-z0-9]+", "-", fallback.lower()).strip("-")


def extract_features(product: CandidateProduct) -> list[str]:
    match = re.search(r"features?\s*:\s*([^|\n]+)", product.notes, re.IGNORECASE)
    if not match:
        return []
    items = (part.strip(" .") for part in match.group(1).split(";"))
    return [item[:1].upper() + item[1:] for item in items if item][:5]
