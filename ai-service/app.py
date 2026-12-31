"""
PixMind AI Service — Main Flask Application
Provides face detection and privacy scanning endpoints.
"""

import os
import sys
import traceback
from flask import Flask, request, jsonify
from config import Config

# Initialize Flask app
app = Flask(__name__)
app.config.from_object(Config)

# Ensure required directories exist
os.makedirs(Config.FACE_CROP_FOLDER, exist_ok=True)

# ============================================================
# Lazy-load heavy models (only when first request comes)
# ============================================================
_ocr_reader = None
_face_app = None
_clip_bundle = None
_yolo_model = None


def get_ocr_reader():
    """Lazy-load EasyOCR reader (downloads model on first use, ~200MB)."""
    global _ocr_reader
    if _ocr_reader is None:
        print("[AI] Loading EasyOCR model (first time may take a few minutes)...")
        import easyocr
        _ocr_reader = easyocr.Reader(Config.OCR_LANGUAGES, gpu=False)
        print("[AI] EasyOCR loaded successfully!")
    return _ocr_reader


def get_face_app():
    """Lazy-load InsightFace model (downloads model on first use, ~300MB)."""
    global _face_app
    if _face_app is None:
        print("[AI] Loading InsightFace model (first time may take a few minutes)...")
        import insightface
        _face_app = insightface.app.FaceAnalysis(
            name=Config.FACE_MODEL_NAME,
            providers=['CPUExecutionProvider']
        )
        _face_app.prepare(ctx_id=0, det_size=(640, 640))
        print("[AI] InsightFace loaded successfully!")
    return _face_app


def _ensure_openclip_regex():
    """Fallback shim if Windows Application Control blocks unsigned third-party regex C extension."""
    try:
        import regex  # noqa: F401
    except ImportError:
        import re as std_re
        import sys
        import types

        shim = types.ModuleType('regex')
        shim.IGNORECASE = std_re.IGNORECASE
        shim.escape = std_re.escape

        def _translate_pattern(pattern):
            if not isinstance(pattern, str):
                return pattern
            return (
                pattern
                .replace(r'[\p{L}]', r'[^\W\d_]')
                .replace(r'[\p{N}]', r'\d')
                .replace(r'[^\s\p{L}\p{N}]', r'[^\s\w]')
            )

        shim.compile = lambda pattern, flags=0: std_re.compile(_translate_pattern(pattern), flags)
        shim.findall = lambda pattern, text, flags=0: std_re.findall(_translate_pattern(pattern), text, flags)
        sys.modules['regex'] = shim


def get_clip_bundle():
    """Lazy-load OpenCLIP model, image preprocess, and tokenizer on CPU."""
    global _clip_bundle
    if _clip_bundle is None:
        print("[AI] Loading OpenCLIP model (first time may take a few minutes)...")
        _ensure_openclip_regex()
        import open_clip
        model, _, preprocess = open_clip.create_model_and_transforms(
            Config.CLIP_MODEL_NAME,
            pretrained=Config.CLIP_PRETRAINED,
            device='cpu'
        )
        model.eval()
        tokenizer = open_clip.get_tokenizer(Config.CLIP_MODEL_NAME)
        _clip_bundle = (model, preprocess, tokenizer)
        print("[AI] OpenCLIP loaded successfully!")
    return _clip_bundle


def get_yolo_model():
    """Lazy-load Ultralytics YOLO model on CPU."""
    global _yolo_model
    if _yolo_model is None:
        print("[AI] Loading YOLO object detection model...")
        from ultralytics import YOLO
        _yolo_model = YOLO(Config.YOLO_MODEL_NAME)
        print("[AI] YOLO loaded successfully!")
    return _yolo_model


# ============================================================
# Routes
# ============================================================

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint."""
    return jsonify({
        'status': 'ok',
        'service': 'PixMind AI Service',
        'version': '1.0.0'
    })


@app.route('/ai/privacy-scan', methods=['POST'])
def privacy_scan():
    """
    Scan an uploaded image for sensitive documents.
    Expects: multipart/form-data with 'image' file
    Returns: { is_sensitive, findings[], keyword_matches[] }
    """
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image file provided'}), 400

        image_file = request.files['image']
        if image_file.filename == '':
            return jsonify({'error': 'Empty filename'}), 400

        # Read image bytes
        import numpy as np
        import cv2

        file_bytes = np.frombuffer(image_file.read(), np.uint8)
        img = cv2.imdecode(file_bytes, cv2.IMREAD_COLOR)

        if img is None:
            return jsonify({'error': 'Could not decode image'}), 400

        # Run OCR
        reader = get_ocr_reader()
        ocr_results = reader.readtext(img)

        # Combine all detected text
        full_text = ' '.join([result[1] for result in ocr_results])

        # Scan for sensitive patterns
        from privacy_scanner import scan_text_for_privacy
        scan_result = scan_text_for_privacy(full_text)

        # Add OCR confidence info
        scan_result['ocr_text_length'] = len(full_text)
        scan_result['ocr_detections'] = len(ocr_results)

        return jsonify(scan_result)

    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/ai/detect-faces', methods=['POST'])
def detect_faces():
    """
    Detect faces in an uploaded image.
    Expects: multipart/form-data with 'image' file
    Returns: { faces: [{ bbox, embedding, confidence }] }
    """
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image file provided'}), 400

        image_file = request.files['image']
        if image_file.filename == '':
            return jsonify({'error': 'Empty filename'}), 400

        # Read image
        import numpy as np
        import cv2

        file_bytes = np.frombuffer(image_file.read(), np.uint8)
        img = cv2.imdecode(file_bytes, cv2.IMREAD_COLOR)

        if img is None:
            return jsonify({'error': 'Could not decode image'}), 400

        # Detect faces
        face_app = get_face_app()
        faces = face_app.get(img)

        results = []
        for i, face in enumerate(faces):
            det_score = float(face.det_score)
            if det_score < Config.FACE_MIN_DET_SCORE:
                continue

            bbox = face.bbox.astype(int).tolist()

            # Save face crop
            x1, y1, x2, y2 = bbox
            # Add some padding to the crop
            h, w = img.shape[:2]
            pad = 20
            x1_pad = max(0, x1 - pad)
            y1_pad = max(0, y1 - pad)
            x2_pad = min(w, x2 + pad)
            y2_pad = min(h, y2 + pad)
            face_crop = img[y1_pad:y2_pad, x1_pad:x2_pad]
            if face_crop.size == 0:
                continue

            # Generate unique filename for the crop
            import uuid
            crop_filename = f"face_{uuid.uuid4().hex[:12]}.jpg"
            crop_path = os.path.join(Config.FACE_CROP_FOLDER, crop_filename)
            cv2.imwrite(crop_path, face_crop)

            results.append({
                'index': len(results),
                'bbox': bbox,
                'confidence': det_score,
                'embedding': face.embedding.tolist(),
                'crop_filename': crop_filename
            })

        return jsonify({
            'model_version': Config.FACE_MODEL_NAME,
            'face_count': len(results),
            'faces': results
        })

    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/ai/analyze-search', methods=['POST'])
def analyze_search():
    """
    Generate normalized CLIP image embedding + YOLO object detections for semantic & object search.
    Expects: multipart/form-data with 'image' file
    Returns: { model_version, clip_embedding, objects, tags }
    """
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image file provided'}), 400

        image_file = request.files['image']
        if image_file.filename == '':
            return jsonify({'error': 'Empty filename'}), 400

        import io
        import torch
        from PIL import Image

        pil_img = Image.open(io.BytesIO(image_file.read())).convert('RGB')

        # 1. CLIP embedding
        clip_model, preprocess, _ = get_clip_bundle()
        image_input = preprocess(pil_img).unsqueeze(0)
        with torch.no_grad():
            features = clip_model.encode_image(image_input)
            features = features / features.norm(dim=-1, keepdim=True)
        clip_embedding = features[0].cpu().tolist()

        # 2. YOLO object detection
        yolo_model = get_yolo_model()
        yolo_results = yolo_model.predict(
            pil_img,
            conf=Config.YOLO_MIN_CONFIDENCE,
            device='cpu',
            verbose=False
        )

        best_by_label = {}
        if yolo_results and len(yolo_results) > 0:
            r = yolo_results[0]
            names = r.names or {}
            if r.boxes is not None:
                for box in r.boxes:
                    cls_id = int(box.cls[0].item())
                    conf = float(box.conf[0].item())
                    label = str(names.get(cls_id, cls_id))
                    if label not in best_by_label or conf > best_by_label[label]:
                        best_by_label[label] = conf

        objects = [
            {'label': label, 'confidence': round(conf, 4)}
            for label, conf in sorted(best_by_label.items(), key=lambda x: x[1], reverse=True)
        ]
        tags = [obj['label'] for obj in objects]

        return jsonify({
            'model_version': f"{Config.CLIP_MODEL_NAME}+{Config.YOLO_MODEL_NAME}",
            'clip_embedding': clip_embedding,
            'objects': objects,
            'tags': tags
        })

    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/ai/encode-text', methods=['POST'])
def encode_text():
    """
    Encode a natural-language search query into a normalized CLIP text embedding.
    Expects JSON: { "query": "sunset on beach" }
    """
    try:
        payload = request.get_json(silent=True) or {}
        query = str(payload.get('query', '')).strip()
        if not query:
            return jsonify({'error': 'Query text is required'}), 400

        import torch

        clip_model, _, tokenizer = get_clip_bundle()
        tokens = tokenizer([query])
        with torch.no_grad():
            text_features = clip_model.encode_text(tokens)
            text_features = text_features / text_features.norm(dim=-1, keepdim=True)

        return jsonify({
            'model_version': Config.CLIP_MODEL_NAME,
            'embedding': text_features[0].cpu().tolist()
        })

    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ============================================================
# Run
# ============================================================
if __name__ == '__main__':
    print(f"[AI] PixMind AI Service starting on port {Config.PORT}...")
    print(f"   Health check:   http://localhost:{Config.PORT}/health")
    print(f"   Privacy scan:   POST http://localhost:{Config.PORT}/ai/privacy-scan")
    print(f"   Face detect:    POST http://localhost:{Config.PORT}/ai/detect-faces")
    print(f"   Search analyze: POST http://localhost:{Config.PORT}/ai/analyze-search")
    print(f"   Encode text:    POST http://localhost:{Config.PORT}/ai/encode-text")
    print()
    app.run(host='0.0.0.0', port=Config.PORT, debug=Config.DEBUG)
