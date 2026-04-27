import gzip
import json
import re
from collections import Counter
from pathlib import Path

LABEL_COLUMNS = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"]
NORMALIZATION = {
    "sucrose": "sugar",
    "fructose": "sugar",
    "glucose syrup": "sugar",
    "dextrose": "sugar",
    "casein": "milk",
    "whey": "milk",
    "lactose": "milk",
    "groundnut": "peanut",
    "soya": "soy",
    "monosodium glutamate": "msg",
}


def default_dataset_paths():
    return [
        Path("data/openfoodfacts.json.gz"),
        Path("data/openfoodfacts-products.jsonl.gz"),
        Path("../ingredient_safety_system/data/openfoodfacts-products.jsonl.gz"),
    ]


def resolve_dataset(path=None):
    if path:
        candidate = Path(path)
        if candidate.exists():
            return candidate
    for candidate in default_dataset_paths():
        if candidate.exists():
            return candidate
    raise FileNotFoundError("OpenFoodFacts JSONL gzip not found. Put it at visiondl/data/openfoodfacts.json.gz or pass --dataset.")


def clean_text(text):
    text = (text or "").lower()
    for source, target in NORMALIZATION.items():
        text = text.replace(source, target)
    text = re.sub(r"[^a-z0-9,%\s-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def extract_ingredients(product):
    return product.get("ingredients_text_en") or product.get("ingredients_text") or product.get("ingredients_text_with_allergens_en") or ""


def weak_labels(text):
    clean = clean_text(text)
    labels = {
        "diabetes": bool(re.search(r"\b(sugar|syrup|maltose|sweetener|honey)\b", clean)) and "no sugar" not in clean,
        "nut": bool(re.search(r"\b(peanut|almond|cashew|walnut|hazelnut|pistachio|nut)\b", clean)),
        "soy": bool(re.search(r"\b(soy|soybean|lecithin)\b", clean)),
        "lactose": bool(re.search(r"\b(milk|cream|butter|cheese|yogurt|casein|whey)\b", clean)),
        "chemical_sensitivity": bool(re.search(r"\b(msg|preservative|benzoate|sorbate|tartrazine|colour|color|additive|e[0-9]{3})\b", clean)),
    }
    return [1.0 if labels[column] else 0.0 for column in LABEL_COLUMNS]


def iter_openfoodfacts(path, limit=None):
    count = 0
    with gzip.open(path, "rt", encoding="utf-8", errors="ignore") as handle:
        for line in handle:
            try:
                product = json.loads(line)
            except json.JSONDecodeError:
                continue
            text = clean_text(extract_ingredients(product))
            if len(text) < 12:
                continue
            name = product.get("product_name") or product.get("product_name_en") or "Ingredient Label"
            yield {"product": name, "text": text, "labels": weak_labels(text)}
            count += 1
            if limit and count >= limit:
                break


def tokenize_text(text):
    return re.findall(r"[a-z0-9%]+", clean_text(text))


def build_vocab(path, limit=None, max_vocab_size=30000, min_freq=2):
    counter = Counter()
    for record in iter_openfoodfacts(path, limit=limit):
        counter.update(tokenize_text(record["text"]))

    vocab = {"<pad>": 0, "<unk>": 1}
    for token, freq in counter.most_common():
        if freq < min_freq or len(vocab) >= max_vocab_size:
            break
        vocab[token] = len(vocab)
    return vocab


def encode_tokens(text, vocab, max_length=160):
    tokens = tokenize_text(text)
    encoded = [vocab.get(token, vocab["<unk>"]) for token in tokens[:max_length]]
    if len(encoded) < max_length:
        encoded.extend([vocab["<pad>"]] * (max_length - len(encoded)))
    return encoded
