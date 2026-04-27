import argparse
import json
import re
from pathlib import Path

import cv2
import numpy as np
import pytesseract
from PIL import Image

from preprocessing import clean_text

LABEL_COLUMNS = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"]
INGREDIENT_HINTS = (
    "ingredient",
    "ingredients",
    "contains",
    "sugar",
    "milk",
    "soy",
    "salt",
    "oil",
    "flour",
)

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "visiondl_model.pt"
META_PATH = ARTIFACT_DIR / "metadata.json"
MODEL_CACHE = {"model": None, "tokenizer": None, "meta_key": None}


def ocr_image(path):
    frame = cv2.imread(str(path))
    if frame is None:
        return {"text": "", "blurry": True, "score": 0.0, "ocr_confidence": 0.0}

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    enlarged = cv2.resize(gray, None, fx=1.8, fy=1.8, interpolation=cv2.INTER_CUBIC)
    filtered = cv2.bilateralFilter(enlarged, 9, 75, 75)
    thresholded = cv2.adaptiveThreshold(
        filtered, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 11
    )

    config = "--oem 3 --psm 6"
    data = pytesseract.image_to_data(
        Image.fromarray(thresholded),
        config=config,
        output_type=pytesseract.Output.DICT,
    )
    words = []
    confidences = []
    for text, conf in zip(data.get("text", []), data.get("conf", [])):
        token = str(text).strip()
        try:
            confidence = float(conf)
        except Exception:
            confidence = -1.0
        if token and confidence >= 0:
            words.append(token)
            confidences.append(confidence)

    merged_text = " ".join(words).strip()
    avg_confidence = round(sum(confidences) / len(confidences), 2) if confidences else 0.0
    return {
        "text": merged_text,
        "blurry": blur < 80,
        "score": round(blur, 2),
        "ocr_confidence": avg_confidence,
    }


def extract_ingredients_list(text):
    compact = text.replace("\n", " ").strip()
    match = re.search(r"(?i)ingredients?\s*[:\-]?\s*(.*)", compact)
    raw = match.group(1) if match else compact
    raw = raw[:500]

    parts = re.split(r"[,.;]|\s{2,}", raw)
    ingredients = []
    for part in parts:
      token = part.strip(" -*•.()[]{}:").title()
      if not 3 <= len(token) <= 40:
          continue
      if re.match(r"^[0-9\s%]+$", token):
          continue
      if not re.search(r"[A-Za-z]{3,}", token):
          continue
      ingredients.append(token)

    unique = []
    seen = set()
    for ingredient in ingredients:
        lowered = ingredient.lower()
        if lowered not in seen:
            seen.add(lowered)
            unique.append(ingredient)
    return unique[:24]


def looks_like_ingredient_text(text, ingredients):
    lowered = text.lower()
    alpha_chars = len(re.findall(r"[a-z]", lowered))
    word_count = len(re.findall(r"\b[a-z]{2,}\b", lowered))
    hint_hits = sum(1 for hint in INGREDIENT_HINTS if hint in lowered)
    return alpha_chars >= 24 and word_count >= 6 and (hint_hits >= 1 or len(ingredients) >= 3)


def get_model_prediction(text):
    if not (MODEL_PATH.exists() and META_PATH.exists()):
        return None

    try:
        import torch
        from transformers import DistilBertTokenizer

        from model import VisionDLModel

        metadata = json.loads(META_PATH.read_text(encoding="utf-8"))
        model_name = metadata.get("model_name", "distilbert-base-uncased")
        meta_key = f"{MODEL_PATH.stat().st_mtime_ns}:{META_PATH.stat().st_mtime_ns}:{model_name}"

        if MODEL_CACHE["meta_key"] != meta_key:
            tokenizer = DistilBertTokenizer.from_pretrained(model_name)
            model = VisionDLModel(model_name)
            model.load_state_dict(torch.load(MODEL_PATH, map_location=torch.device("cpu")))
            model.eval()
            MODEL_CACHE["tokenizer"] = tokenizer
            MODEL_CACHE["model"] = model
            MODEL_CACHE["meta_key"] = meta_key

        tokenizer = MODEL_CACHE["tokenizer"]
        model = MODEL_CACHE["model"]

        tokens = tokenizer(
            clean_text(text),
            padding="max_length",
            truncation=True,
            max_length=160,
            return_tensors="pt",
        )

        with torch.no_grad():
            probs = model(tokens["input_ids"], tokens["attention_mask"])[0]

        return {label: round(float(probs[i]), 2) for i, label in enumerate(LABEL_COLUMNS)}
    except Exception as error:
        print(f"Inference error: {error}")
        return None


def rule_scores(text):
    cleaned = clean_text(text)
    scores = {label: 0.0 for label in LABEL_COLUMNS}
    if re.search(r"\b(sugar|syrup|fructose|glucose|dextrose|honey|maltodextrin|sucrose)\b", cleaned):
        scores["diabetes"] = 0.95
    if re.search(r"\b(peanut|almond|cashew|walnut|hazelnut|pistachio|pecan|nut)\b", cleaned):
        scores["nut"] = 0.98
    if re.search(r"\b(soy|soybean|lecithin)\b", cleaned):
        scores["soy"] = 0.9
    if re.search(r"\b(milk|cream|butter|casein|whey|cheese|lactose|yogurt)\b", cleaned):
        scores["lactose"] = 0.92
    if re.search(r"\b(msg|preservative|benzoate|sorbate|tartrazine|color|colour|additive|e[0-9]{3})\b", cleaned):
        scores["chemical_sensitivity"] = 0.85
    return scores


def generate_reasons(scores, blurry, ocr_reliable, model_ready):
    reasons = []
    if not ocr_reliable:
        reasons.append("Ingredient text could not be read clearly. Please rescan in better light.")
    if not model_ready:
        reasons.append("Trained DistilBERT plus CNN weights are not available yet; using verified keyword rules only.")
    if scores["diabetes"] >= 0.7:
        reasons.append("High sugar content detected")
    if scores["nut"] >= 0.7:
        reasons.append("Contains nut allergens")
    if scores["soy"] >= 0.7:
        reasons.append("Contains soy")
    if scores["lactose"] >= 0.7:
        reasons.append("Contains dairy or lactose")
    if scores["chemical_sensitivity"] >= 0.7:
        reasons.append("Contains artificial additives")
    if blurry:
        reasons.append("Image was blurry, which reduces OCR reliability")
    if not reasons:
        reasons.append("No major risk factors detected from readable ingredients")
    return reasons


def build_unreadable_result(blurry, model_ready, ocr_confidence):
    scores = {label: 0.0 for label in LABEL_COLUMNS}
    return {
        "product": "Ingredient Label",
        "status": "MODERATE",
        "risk_scores": scores,
        "ingredients": [],
        "reasons": generate_reasons(scores, blurry, False, model_ready),
        "confidence": round(0.2 if ocr_confidence < 35 else 0.35, 2),
        "is_blurry": blurry,
        "ocr_reliable": False,
        "ocr_confidence": ocr_confidence,
        "model_ready": model_ready,
        "suggestion": "Retake the image with the ingredients panel centered and sharply focused.",
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--image", action="append", default=[])
    parser.add_argument("--text", default="")
    parser.add_argument("--product", default="")
    parser.add_argument("--is-blurry", default="false")
    args = parser.parse_args()

    observations = []
    any_blurry = str(args.is_blurry).lower() == "true"

    for image_path in args.image:
        observation = ocr_image(image_path)
        observations.append(observation)
        any_blurry = any_blurry or observation["blurry"]

    merged_text = " ".join(
        part for part in [args.text] + [observation["text"] for observation in observations] if part
    ).strip()
    ingredients = extract_ingredients_list(merged_text)
    ocr_confidence = round(
        sum(observation["ocr_confidence"] for observation in observations) / len(observations),
        2,
    ) if observations else 0.0

    model_ready = MODEL_PATH.exists() and META_PATH.exists()
    ocr_reliable = looks_like_ingredient_text(merged_text, ingredients)

    if not ocr_reliable and not args.text:
        print(json.dumps(build_unreadable_result(any_blurry, model_ready, ocr_confidence)))
        return

    cleaned_text = clean_text(merged_text)
    rules_res = rule_scores(cleaned_text) if ocr_reliable else {label: 0.0 for label in LABEL_COLUMNS}
    model_res = get_model_prediction(cleaned_text) if (ocr_reliable and model_ready) else None

    final_scores = {}
    for label in LABEL_COLUMNS:
        model_value = model_res[label] if model_res else 0.0
        rule_value = rules_res[label]
        final_scores[label] = round(max(model_value, rule_value), 2)

    max_risk = max(final_scores.values()) if final_scores else 0.0
    status = "RESTRICTED" if max_risk >= 0.75 else "MODERATE" if max_risk >= 0.4 else "SAFE"
    confidence = 0.92 if model_res else 0.7 if ocr_reliable else 0.25

    result = {
        "product": args.product or "Detected Product",
        "status": status,
        "risk_scores": final_scores,
        "ingredients": ingredients,
        "reasons": generate_reasons(final_scores, any_blurry, ocr_reliable, model_ready),
        "confidence": round(confidence, 2),
        "is_blurry": any_blurry,
        "ocr_reliable": ocr_reliable,
        "ocr_confidence": ocr_confidence,
        "model_ready": model_ready,
        "suggestion": (
            "Product contains ingredients you should avoid."
            if status == "RESTRICTED"
            else "Review ingredients carefully."
            if status == "MODERATE"
            else "No major risks detected."
        ),
    }
    print(json.dumps(result))


if __name__ == "__main__":
    main()
