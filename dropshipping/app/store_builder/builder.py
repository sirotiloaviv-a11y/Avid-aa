from __future__ import annotations

from decimal import ROUND_FLOOR, Decimal

from ..config import Settings
from ..copywriting import clean_title, clip_words, extract_features, profile_for, slugify
from ..models import CandidateProduct, FaqItem, StoreDraft, StoreReference, cents


def _compare_at(price: Decimal, markup: Decimal) -> Decimal | None:
    if markup <= 1:
        return None
    charm = (price * markup).to_integral_value(ROUND_FLOOR) + Decimal("0.99")
    return charm if charm > price else None


def build_store_draft(product: CandidateProduct, settings: Settings) -> StoreDraft:
    title = clean_title(product.title)
    profile = profile_for(product.category)
    features = extract_features(product)
    delivery = f"{settings.shipping_days_min}-{settings.shipping_days_max} business days"

    benefits = features + [
        f"Made for {profile.audience}",
        f"Lightweight at {product.weight_kg:g} kg",
        f"{settings.returns_days}-day returns",
    ]
    description = (
        f"{profile.problem}. {title} is a simple way to get {profile.outcome}."
        + (f" The details that matter: {', '.join(f[:1].lower() + f[1:] for f in features)}." if features else "")
        + f" Order today and it arrives in {delivery}, with {settings.returns_days} days to change your mind."
    )
    faq = [
        FaqItem(question="How long does delivery take?", answer=f"Orders usually arrive within {delivery}. You get a tracking number once yours ships."),
        FaqItem(question="What if it is not right for me?", answer=f"Contact us within {settings.returns_days} days of delivery and we will arrange a return."),
        FaqItem(question="Who is it for?", answer=f"It is designed with {profile.audience} in mind."),
        FaqItem(question="How much does it weigh?", answer=f"About {product.weight_kg:g} kg."),
    ]  # fmt: skip

    # The margin and score were computed at est_price, so that is the price.
    price = cents(product.est_price)
    compare_at = _compare_at(price, settings.compare_at_markup)

    review = ["Check the copy against the supplier listing", "Confirm you have the right to use the supplier's images"]
    if compare_at:
        review.append("Compare-at price is a suggestion: keep it only if the product was really sold at that price")
    if not features:
        review.append("No 'Features:' in notes, so benefits are generic")
    if not product.image_url:
        review.append("No product image")

    return StoreDraft(
        product_id=product.product_id,
        title=title,
        slug=slugify(title, product.product_id),
        description=description,
        benefits=benefits,
        faq=faq,
        price=price,
        compare_at_price=compare_at,
        currency=settings.currency,
        seo_title=clip_words(title, 60),
        seo_description=clip_words(f"{title}: {profile.outcome}. Delivery in {delivery}, {settings.returns_days}-day returns.", 155),
        product_type=product.category.title(),
        tags=[product.category, "pipeline-draft"],
        image_urls=[product.image_url] if product.image_url else [],
        supplier_cost=product.supplier_cost,
        weight_kg=product.weight_kg,
        shipping_policy=(
            f"Orders are processed within 1-3 business days and usually arrive within {delivery}. "
            "A tracking number is emailed when the order ships. Customs duties, where they apply, are shown at "
            "checkout or payable on delivery. If an order has not arrived 10 business days after the estimate, "
            "contact us for a replacement or refund."
        ),
        returns_policy=(
            f"Items can be returned within {settings.returns_days} days of delivery, unused and in original "
            "packaging. Contact us first for the return address. Refunds go to the original payment method "
            "within 10 business days of receiving the return. Damaged or incorrect items are replaced or "
            "refunded at no cost. This does not limit your statutory consumer rights."
        ),
        store=StoreReference(
            store_domain=settings.shopify_store_domain, payment_provider_ref=settings.payment_provider_ref
        ),
        review_notes=review,
    )  # fmt: skip
