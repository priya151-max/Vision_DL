import json
from pathlib import Path

import torch

from model import LABEL_COLUMNS, VisionDLModel

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "visiondl_model.pt"
META_PATH = ARTIFACT_DIR / "metadata.json"
TB_DIR = ARTIFACT_DIR / "tensorboard"


def count_parameters(model):
    total = sum(param.numel() for param in model.parameters())
    trainable = sum(param.numel() for param in model.parameters() if param.requires_grad)
    return total, trainable


def main():
    metadata = {}
    if META_PATH.exists():
      metadata = json.loads(META_PATH.read_text(encoding="utf-8"))

    model = VisionDLModel(metadata.get("model_name", "distilbert-base-uncased"))
    total_params, trainable_params = count_parameters(model)

    payload = {
        "artifacts_ready": MODEL_PATH.exists() and META_PATH.exists(),
        "model_path": str(MODEL_PATH),
        "metadata_path": str(META_PATH),
        "tensorboard_logdir": str(TB_DIR),
        "architecture": metadata.get("architecture", "DistilBERT+CNN Fusion"),
        "model_name": metadata.get("model_name", "distilbert-base-uncased"),
        "labels": metadata.get("labels", LABEL_COLUMNS),
        "total_parameters": total_params,
        "trainable_parameters": trainable_params,
        "summary": [
            "DistilBERT encoder -> token embeddings",
            "1D CNN over sequence hidden states",
            "Adaptive max pooling",
            "Fusion dense layer",
            "Sigmoid multi-label classifier",
        ],
        "metadata": metadata,
    }
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
