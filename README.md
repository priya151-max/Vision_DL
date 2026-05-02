# VisionDL - Verified Ingredient Scanner and Intelligent Observation Network

VisionDL is a food-label safety system that combines OCR, ingredient analysis, user sensitivity profiles, and a DistilBERT+CNN classifier to help users decide whether a product is safe, cautionary, or unsafe.

The project is split into four parts:

- `frontend`: React + Vite user interface
- `backend`: Node.js + Express API, history, analytics, and user profile logic
- `ai-model`: OCR-assisted inference and DistilBERT+CNN training pipeline
- `hardware`: Raspberry Pi camera and button service for live capture

## What It Does

- Scans product ingredient labels from uploaded images or Raspberry Pi camera captures
- Extracts ingredient text with OCR preprocessing
- Scores five risk categories:
  - `diabetes` / sugar
  - `nut`
  - `soy`
  - `lactose`
  - `chemical_sensitivity`
- Applies user sensitivity rules so saved allergies can upgrade a scan to unsafe
- Stores scan history and analytics per user
- Pushes results to the frontend in real time with Server-Sent Events
- Plays safe / unsafe voice feedback and shows instant scan popups in the UI

## Current Architecture

### Frontend

The frontend is a React 19 app built with Vite. It includes:

- forest-themed dashboard UI
- scan page with live Pi preview and manual upload
- history comparison view
- analytics charts
- model inspection tab
- settings for language, contrast, and user sensitivities

Main frontend entry points:

- [frontend/src/App.tsx](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/frontend/src/App.tsx)
- [frontend/src/components.tsx](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/frontend/src/components.tsx)
- [frontend/src/styles.css](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/frontend/src/styles.css)

### Backend

The backend is a Node.js Express service that:

- handles login and registration
- stores users and scan history
- serves analytics
- receives uploads from browser or Raspberry Pi
- runs Python inference
- applies user sensitivity overrides before saving and broadcasting results

Main backend file:

- [backend/src/server.js](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/backend/src/server.js)

### AI Model

The AI pipeline uses:

- Tesseract OCR for ingredient text extraction
- image preprocessing with OpenCV
- DistilBERT tokenizer and backbone
- a 1D CNN branch over DistilBERT hidden states
- sigmoid multi-label classification for the five risk categories

Main model files:

- [ai-model/model.py](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/ai-model/model.py)
- [ai-model/train_model.py](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/ai-model/train_model.py)
- [ai-model/infer.py](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/ai-model/infer.py)
- [ai-model/preprocessing.py](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/ai-model/preprocessing.py)

### Hardware

The Raspberry Pi service:

- captures frames from the Pi camera
- monitors a physical button
- performs blur scoring
- sends the best frame to the backend
- serves MJPEG preview and status endpoints for the frontend
## Raspberry Pi 4B
<img width="1000" height="648" alt="pi" src="https://github.com/user-attachments/assets/86aeb89d-dab6-41bf-a5a7-ac914c37933b" />
## Raspberry Pi Camera
<img width="225" height="225" alt="cam" src="https://github.com/user-attachments/assets/9454b095-3947-410e-9610-a25c7f2e435e" />
## button
<img width="261" height="265" alt="image" src="https://github.com/user-attachments/assets/035ac711-a557-4a40-b0fb-552bbf96112d" />

# Hardware Connection
<img width="1082" height="761" alt="image" src="https://github.com/user-attachments/assets/8b21c51c-9ddf-43c5-b035-cc74b6956faa" />


Main hardware file:

- [hardware/pi_camera_service.py](c:/Users/kpriy/Downloads/Vision_DL-main/Vision_DL-main/hardware/pi_camera_service.py)

## Project Structure

```text
Vision_DL-main/
├─ ai-model/
├─ backend/
├─ frontend/
├─ hardware/
└─ data/
```

## Requirements

### Software

- Python 3.11 recommended
- Node.js 18+ recommended
- npm
- Tesseract OCR installed and available in `PATH`

### Optional Hardware

- Raspberry Pi 4
- compatible Pi camera
- physical push button on configured GPIO pin

## Setup

### 1. Frontend

```bash
cd frontend
npm install
npm run dev
```

Default dev server:

- `http://127.0.0.1:5173`

### 2. Backend

```bash
cd backend
npm install
npm run dev
```

Default backend server:

- `http://127.0.0.1:8080`

### 3. AI Model Dependencies

```bash
cd ai-model
pip install -r requirements.txt
```

### 4. Hardware Service

```bash
cd hardware
pip install -r requirements.txt
python pi_camera_service.py
```

Default hardware server:

- `http://127.0.0.1:5001`

## Training the Model

VisionDL expects an OpenFoodFacts dataset file such as:

- `C:\Users\kpriy\Downloads\openfoodfacts-products.jsonl.gz`

Example training command:

```bash
cd ai-model
python train_model.py --dataset "C:\Users\kpriy\Downloads\openfoodfacts-products.jsonl.gz" --limit 200 --epochs 1 --batch-size 8 --out artifacts
```

This writes:

- `ai-model/artifacts/visiondl_model.pt`
- `ai-model/artifacts/metadata.json`

The metadata is also used by the frontend model tab and backend model info endpoint.

## Inference Flow

1. User uploads an image or presses the Raspberry Pi button.
2. The backend sends the request to the Python inference script.
3. OCR extracts ingredient text.
4. The DistilBERT+CNN model generates risk scores.
5. Rule-based checks are still used as a safety fallback for high-confidence known ingredients.
6. The backend applies user sensitivity overrides.
7. The frontend receives the result instantly and shows a popup, toast, and voice alert.

## User Sensitivity Logic

The backend stores a per-user `allergy_profile`. If a selected sensitivity is strongly detected in the scan, the result can be escalated to `RESTRICTED`.

Example:

- if the user selects sugar sensitivity
- and the scan shows high sugar risk
- the final result is marked unsafe for that user

## API Overview

Main backend routes:

- `POST /auth/register`
- `POST /auth/login`
- `PATCH /auth/profile`
- `POST /upload`
- `GET /history`
- `GET /analytics`
- `GET /stats`
- `GET /events`
- `GET /model-info`

Main hardware routes:

- `GET /stream`
- `GET /status`
- `POST /capture`

## Notes on Accuracy

This project uses both model output and deterministic ingredient rules. OCR quality still has a strong effect on accuracy, especially when:

- the image is blurry
- text is too small
- the ingredient panel is tilted
- glare covers part of the label

For best results:

- capture the ingredients panel directly
- use bright, even lighting
- keep the camera steady
- retake the image if OCR confidence is low

## Build Check

Frontend production build:

```bash
cd frontend
npm run build
```

Backend syntax check:

```bash
node --check backend/src/server.js
```

Python syntax check:

```bash
python -m py_compile ai-model/infer.py ai-model/train_model.py hardware/pi_camera_service.py
```

## Known Limitations

- full DistilBERT training on CPU is slow
- OCR quality depends heavily on image quality
- TensorBoard log viewing may require additional local Python package cleanup depending on environment
- Raspberry Pi user email must match the active frontend user for direct scan-to-dashboard updates

## License

No license file is currently included in this repository.
