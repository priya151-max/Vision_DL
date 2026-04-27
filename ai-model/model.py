import torch
import torch.nn as nn
from transformers import DistilBertModel

LABEL_COLUMNS = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"]


class VisionDLModel(nn.Module):
    def __init__(self, model_name="distilbert-base-uncased", num_labels=len(LABEL_COLUMNS)):
        super().__init__()
        self.distilbert = DistilBertModel.from_pretrained(model_name)
        self.conv1 = nn.Conv1d(in_channels=768, out_channels=128, kernel_size=3, padding=1)
        self.pool = nn.AdaptiveMaxPool1d(1)
        self.fc1 = nn.Linear(768 + 128, 256)
        self.dropout = nn.Dropout(0.2)
        self.classifier = nn.Linear(256, num_labels)
        self.sigmoid = nn.Sigmoid()

    def forward(self, input_ids, attention_mask):
        outputs = self.distilbert(input_ids=input_ids, attention_mask=attention_mask)
        last_hidden_state = outputs.last_hidden_state
        cls_token = last_hidden_state[:, 0, :]
        x_cnn = last_hidden_state.transpose(1, 2)
        x_cnn = torch.relu(self.conv1(x_cnn))
        x_cnn = self.pool(x_cnn).squeeze(2)
        combined = torch.cat((cls_token, x_cnn), dim=1)
        x = torch.relu(self.fc1(combined))
        x = self.dropout(x)
        logits = self.classifier(x)
        return self.sigmoid(logits)
