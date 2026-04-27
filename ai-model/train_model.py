import argparse
import json
from pathlib import Path

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, IterableDataset
from tqdm import tqdm
from transformers import DistilBertTokenizer

from model import LABEL_COLUMNS, VisionDLModel
from preprocessing import iter_openfoodfacts, resolve_dataset


class VisionDLDataset(IterableDataset):
    def __init__(self, dataset_path, tokenizer, limit=None):
        self.dataset_path = dataset_path
        self.tokenizer = tokenizer
        self.limit = limit

    def __iter__(self):
        for record in iter_openfoodfacts(self.dataset_path, limit=self.limit):
            text = record["text"]
            labels = torch.tensor(record["labels"], dtype=torch.float32)
            tokens = self.tokenizer(
                text,
                padding="max_length",
                truncation=True,
                max_length=160,
                return_tensors="pt",
            )
            yield {
                "input_ids": tokens["input_ids"].squeeze(0),
                "attention_mask": tokens["attention_mask"].squeeze(0),
                "labels": labels,
            }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", default=None)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=2e-5)
    parser.add_argument("--model-name", default="distilbert-base-uncased")
    parser.add_argument("--out", default="artifacts")
    args = parser.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {device}")

    dataset_path = resolve_dataset(args.dataset)
    tokenizer = DistilBertTokenizer.from_pretrained(args.model_name)
    model = VisionDLModel(args.model_name).to(device)

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    tb_dir = out_dir / "tensorboard"

    dataset = VisionDLDataset(dataset_path, tokenizer, limit=args.limit)
    dataloader = DataLoader(dataset, batch_size=args.batch_size)

    optimizer = optim.AdamW(model.parameters(), lr=args.lr)
    criterion = nn.BCELoss()

    model.train()
    for epoch in range(args.epochs):
        loop = tqdm(dataloader, desc=f"Epoch {epoch + 1}/{args.epochs}")
        total_loss = 0.0
        batch_count = 0
        for batch in loop:
            input_ids = batch["input_ids"].to(device)
            attention_mask = batch["attention_mask"].to(device)
            labels = batch["labels"].to(device)

            optimizer.zero_grad()
            outputs = model(input_ids, attention_mask)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()

            total_loss += loss.item()
            batch_count += 1
            loop.set_postfix(loss=loss.item())

        avg_loss = total_loss / max(batch_count, 1)
        print(f"Average Loss: {avg_loss:.4f}")

    torch.save(model.state_dict(), out_dir / "visiondl_model.pt")
    with (out_dir / "metadata.json").open("w", encoding="utf-8") as handle:
        json.dump(
            {
                "labels": LABEL_COLUMNS,
                "model_name": args.model_name,
                "architecture": "DistilBERT+CNN Fusion",
                "device": str(device),
                "tensorboard_logdir": str(tb_dir),
                "epochs": args.epochs,
                "batch_size": args.batch_size,
                "learning_rate": args.lr,
            },
            handle,
            indent=2,
        )
    print(f"Model saved to {out_dir / 'visiondl_model.pt'}")


if __name__ == "__main__":
    main()
