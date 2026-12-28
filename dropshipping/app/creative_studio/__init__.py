"""Three ad angles per product, plus briefs for image and video tools."""

from __future__ import annotations

from ..config import Settings
from ..copywriting import clean_title, clip_words, extract_features, profile_for
from ..models import AdVariation, CandidateProduct, CreativeBrief, CreativePack, ScriptScene

MUST_AVOID = [
    "Invented reviews, ratings, sales counts or 'as seen on' logos",
    "Before/after or health claims",
    "Other brands' logos, characters or copyrighted music",
    "Product colours, parts or features that differ from the reference image",
]


def _script(*scenes: tuple[int, int, str, str, str]) -> list[ScriptScene]:
    return [
        ScriptScene(start_s=a, end_s=b, visual=visual, voiceover=voice, on_screen_text=text)
        for a, b, visual, voice, text in scenes
    ]


def build_creative_pack(product: CandidateProduct, settings: Settings) -> CreativePack:
    title = clean_title(product.title)
    short = clip_words(title, 40)
    profile = profile_for(product.category)
    features = extract_features(product)
    first = features[0] if features else "Simple to use"
    second = features[1] if len(features) > 1 else f"Only {product.weight_kg:g} kg"
    delivery = f"{settings.shipping_days_min}-{settings.shipping_days_max} business days"
    returns = f"{settings.returns_days}-day returns"
    price = f"{product.est_price:.2f} {settings.currency}"

    variations = [
        AdVariation(
            variant="A", angle="Problem and solution",
            hook=f"{profile.problem}.",
            primary_text=f"{profile.problem}. {title} helps you get {profile.outcome}.\n\n• {first}\n• {second}\n• {returns}",
            headline=short, cta="SHOP_NOW",
            video_script=_script(
                (0, 3, "Close-up of the everyday problem, handheld", f"{profile.problem}.", "Sound familiar?"),
                (3, 7, "Product enters frame and is put to use", f"This is the {short}.", short),
                (7, 12, "Two quick shots, one per feature", f"{first}. {second}.", first),
                (12, 15, "Product on a clean background", "Tap to see how it works.", "Shop now"),
            ),
        ),
        AdVariation(
            variant="B", angle="Product demonstration",
            hook=f"Watch the {short} in action.",
            primary_text=f"One product, shown exactly as it works. {title}: {first[:1].lower() + first[1:]}.\n\nMade for {profile.audience}.",
            headline="See how it works", cta="LEARN_MORE",
            video_script=_script(
                (0, 2, "Top-down shot, hands pick up the product", "Watch this.", "Watch this"),
                (2, 9, "One uncut take of the product being used", f"{first}.", first),
                (9, 12, "Close-up of the detail that makes it work", f"{second}.", second),
                (12, 15, "Finished result", "See more on our site.", "Learn more"),
            ),
        ),
        AdVariation(
            variant="C", angle="Straightforward offer",
            hook=f"{short} for {price}.",
            primary_text=f"No gimmicks:\n\n✓ {title}\n✓ {price}\n✓ Delivery in {delivery}\n✓ {returns}",
            headline=f"{price} with {returns}", cta="BUY_NOW",
            video_script=_script(
                (0, 3, "Product centred, price appears", f"The {short}, {price}.", price),
                (3, 8, "Three fast cuts of the product in use", f"{first}. {second}.", second),
                (8, 12, "Parcel being opened", f"Delivered in {delivery}.", delivery),
                (12, 15, "Product with returns text", f"And you get {returns}.", returns),
            ),
        ),
    ]  # fmt: skip

    briefs = [
        CreativeBrief(
            variant=v.variant,
            objective=f"{v.angle}: earn a click from {profile.audience}",
            audience=profile.audience,
            aspect_ratios=["9:16", "1:1", "4:5"],
            image_prompt=(
                f"Photorealistic photo of {title} in a natural {product.category} setting, soft daylight, "
                "product sharp and centred, room for text at the top. Match the reference image exactly."
            ),
            video_prompt="15-second vertical video. " + " ".join(f"[{s.start_s}-{s.end_s}s] {s.visual}." for s in v.video_script),
            reference_images=[product.image_url] if product.image_url else [],
            must_avoid=MUST_AVOID,
        )
        for v in variations
    ]  # fmt: skip
    return CreativePack(product_id=product.product_id, variations=variations, briefs=briefs)
